"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { type FormState, run } from "@/server/action";
import { addToCart, removeFromCart, setQuantity } from "@/server/cart";
import { asActor, asSystem, sql } from "@/server/db";
import { cartActor, currentActor, requireUser } from "@/server/session";
import { applyTransition, placeOrder } from "@/server/orders";
import { startPayment, verifyPayment } from "@/server/payments";
import { UserError } from "@/server/errors";
import { limit } from "@/server/rate-limit";
import { addressSchema, checked, email, id, many, phone, text, whole } from "@/lib/schemas";
import { ONLINE_METHODS } from "@/lib/payments";

const refresh = () => revalidatePath("/", "layout");

export async function addItem(_: FormState, fd: FormData) {
  return run(fd, z.object({ offerId: id, quantity: whole(1, 9999).default(1) }), async (d) => {
    await limit("cart", 120, 600);
    const a = await cartActor();
    await asActor(a, (db) => addToCart(db, a, d.offerId, d.quantity));
    refresh();
    return "Added to your cart.";
  });
}
/** Adds every part of a computer from the PC builder, or none of them when one is not available. */
export async function addBuild(_: FormState, fd: FormData) {
  return run(fd, z.object({ item: many.pipe(z.array(z.string().regex(/^[0-9a-f-]{36}:[1-4]$/)).min(1, "Choose a part first.").max(12)) }), async (d) => {
    await limit("cart", 120, 600);
    const a = await cartActor();
    await asActor(a, async (db) => { for (const i of d.item) { const [offer, n] = i.split(":"); await addToCart(db, a, id.parse(offer), Number(n)); } });
    refresh();
    return "Every part is in your cart.";
  });
}
export async function updateItem(_: FormState, fd: FormData) {
  return run(fd, z.object({ offerId: id, quantity: whole(1, 9999) }), async (d) => {
    const a = await cartActor();
    await asActor(a, (db) => setQuantity(db, a, d.offerId, d.quantity));
    refresh();
    return "Quantity updated.";
  });
}
export async function removeItem(_: FormState, fd: FormData) {
  return run(fd, z.object({ offerId: id }), async (d) => { const a = await cartActor(); await asActor(a, (db) => removeFromCart(db, a, d.offerId)); refresh(); });
}
export async function toggleWish(_: FormState, fd: FormData) {
  return run(fd, z.object({ productId: id }), async ({ productId }) => {
    const { user } = await requireUser();
    const added = await asActor(await currentActor(), async (db) => {
      const w = await db.one<{ id: string }>(sql`INSERT INTO wishlists (user_id) VALUES (${user.id}) ON CONFLICT (user_id) DO UPDATE SET user_id = EXCLUDED.user_id RETURNING id`);
      if ((await db.run(sql`DELETE FROM wishlist_items WHERE wishlist_id = ${w.id} AND product_id = ${productId}`)).rowCount) return false;
      return !!(await db.run(sql`INSERT INTO wishlist_items (wishlist_id, product_id) SELECT ${w.id}, id FROM products WHERE id = ${productId} AND status = 'approved' AND kind = 'part'`)).rowCount;
    });
    refresh();
    return added ? "Saved to your wishlist." : "Removed from your wishlist.";
  });
}
export async function moveToCart(_: FormState, fd: FormData) {
  return run(fd, z.object({ productId: id, offerId: id }), async (d) => {
    const { user } = await requireUser(), a = await currentActor();
    await asActor(a, async (db) => {
      await addToCart(db, a, d.offerId, 1);
      await db.run(sql`DELETE FROM wishlist_items i USING wishlists w WHERE w.id = i.wishlist_id AND w.user_id = ${user.id} AND i.product_id = ${d.productId}`);
    });
    refresh();
    return "Moved to your cart.";
  });
}
export async function submitOrder(_: FormState, fd: FormData) {
  const choices = Object.fromEntries([...fd.entries()].filter(([k, v]) => k.startsWith("ship_") && typeof v === "string").map(([k, v]) => [k.slice(5), String(v)]));
  const saved = fd.get("addressId");
  if (saved && saved !== "new") for (const k of ["fullName", "phone", "line1", "line2", "city", "state", "pin"]) fd.delete(k);
  const base = z.object({
    contactName: text("your name", 120), contactEmail: email, contactPhone: phone,
    addressId: z.union([z.literal("new"), id]).default("new"), saveAddress: checked,
    payment: z.enum([...ONLINE_METHODS, "cod"], { error: "Choose how to pay." }), expectedTotal: whole(0, Number.MAX_SAFE_INTEGER),
  });
  return run(fd, saved && saved !== "new" ? base : base.extend(addressSchema.shape), async (d) => {
    const { user } = await requireUser();
    await limit("order", 20, 3600, user.id);
    let address;
    if (d.addressId === "new") {
      address = addressSchema.parse({ ...d, line2: ("line2" in d && d.line2) || "", label: "Address" });
      if (d.saveAddress) await asActor(await currentActor(), (db) => insertAddress(db, user.id, address!));
    } else {
      const row = await asActor(await currentActor(), (db) => db.maybe<Record<string, string | null>>(sql`SELECT label, full_name AS "fullName", phone, line1, line2, city, state, pin FROM addresses WHERE id = ${d.addressId} AND user_id = ${user.id}`));
      if (!row) throw new UserError("Choose a delivery address.");
      address = addressSchema.parse({ ...row, line2: row.line2 ?? "" });
    }
    const o = await placeOrder({ userId: user.id, email: d.contactEmail, contactName: d.contactName, contactPhone: d.contactPhone, address, choices, method: d.payment === "cod" ? "cod" : "razorpay", expectedTotal: d.expectedTotal });
    refresh();
    redirect(o.online ? `/checkout/pay/${o.id}?with=${d.payment}` : `/account/orders/${o.id}?placed=1`);
  });
}
async function insertAddress(db: import("@/server/db").Db, userId: string, a: z.output<typeof addressSchema>) {
  await db.run(sql`INSERT INTO addresses (user_id, label, full_name, phone, line1, line2, city, state, pin, is_default)
    VALUES (${userId}, ${a.label}, ${a.fullName}, ${a.phone}, ${a.line1}, ${a.line2}, ${a.city}, ${a.state}, ${a.pin}, NOT EXISTS (SELECT 1 FROM addresses WHERE user_id = ${userId}))`);
}
export async function beginPayment(orderId: string) {
  const { user } = await requireUser();
  try { await limit("pay", 30, 3600, user.id); return { ok: true as const, ...(await startPayment(id.parse(orderId), user.id)) }; }
  catch (e) { return { ok: false as const, message: e instanceof UserError ? e.message : "The payment could not be started. Try again." }; }
}
export async function finishPayment(input: { providerOrderId: string; paymentId: string; signature: string }) {
  const { user } = await requireUser();
  const s = z.string().min(1).max(200);
  try {
    const orderId = await verifyPayment(z.object({ providerOrderId: s, paymentId: s, signature: s }).parse(input), user.id);
    refresh();
    return { ok: true as const, orderId };
  } catch (e) { return { ok: false as const, message: e instanceof UserError ? e.message : "The payment could not be verified. Contact support before paying again." }; }
}
export async function customerOrderAction(_: FormState, fd: FormData) {
  return run(fd, z.object({ id, to: z.enum(["cancelled", "return_requested"]), reason: z.string().trim().max(500).default("") }), async (d) => {
    const { user } = await requireUser();
    await asSystem((db) => applyTransition(db, d.id, d.to, "customer", { id: user.id, email: user.email }, { reason: d.reason }, undefined, user.id));
    refresh();
    return d.to === "cancelled" ? "Order cancelled." : "Return requested. The seller will review it.";
  });
}
export async function submitReview(_: FormState, fd: FormData) {
  return run(fd, z.object({ itemId: id, rating: whole(1, 5), body: text("your review", 2000, 10) }), async (d) => {
    const { user } = await requireUser();
    await asSystem(async (db) => {
      const r = await db.run(sql`INSERT INTO reviews (product_id, user_id, order_item_id, rating, body, author_name)
        SELECT i.product_id, ${user.id}, i.id, ${d.rating}, ${d.body}, split_part(p.full_name, ' ', 1) FROM order_items i JOIN seller_orders so ON so.id = i.seller_order_id JOIN user_profiles p ON p.user_id = i.customer_id
        WHERE i.id = ${d.itemId} AND i.customer_id = ${user.id} AND so.delivered_at IS NOT NULL ON CONFLICT DO NOTHING`);
      if (!r.rowCount) throw new UserError("You can review each delivered item once.");
    });
    refresh();
    return "Review published.";
  });
}
