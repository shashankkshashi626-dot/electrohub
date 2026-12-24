"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { type FormState, run } from "@/server/action";
import { audit } from "@/server/audit";
import { encrypt } from "@/server/crypto";
import { asActor, asSystem, type Db, sql } from "@/server/db";
import { UserError } from "@/server/errors";
import { changeOffer } from "@/server/offers";
import { applyTransition } from "@/server/orders";
import { productSchema, saveImages, writeProduct } from "@/server/products";
import { limit } from "@/server/rate-limit";
import { submitApplication } from "@/server/sellers";
import { currentActor, requireSeller, requireUser } from "@/server/session";
import { isUpload, savePrivateFile } from "@/server/storage";
import { checked, email, gstin, id, ifsc, many, optional, optionalRupees, optionalUrl, phone, pin, rupees, state, text, whole } from "@/lib/schemas";
import { SELLER_ORDER_STATUSES } from "@/lib/order-state";
import { BUSINESS_TYPES } from "@/lib/seller";

const refresh = () => revalidatePath("/", "layout");
const me = async () => { const s = await requireSeller(); return { ...s, by: { id: s.user.id, email: s.user.email }, actor: await currentActor() }; };

export async function apply(_: FormState, fd: FormData) {
  const schema = z.object({
    businessName: text("the business name", 160), contactPerson: text("the contact person", 120), email, phone, address: text("the business address", 300), state, city: text("the city", 100), pin, gstin,
    businessType: z.enum(BUSINESS_TYPES, { error: "Choose a business type." }), categories: many.pipe(z.array(z.uuid()).min(1, "Choose at least one category.")), website: optionalUrl,
    registration: z.any(), authorisation: z.any(), confirm: checked.refine((v) => v, "Confirm that the details are correct."),
  });
  return run(fd, schema, async (d) => {
    const { user } = await requireUser();
    await limit("apply", 8, 3600, user.id);
    const reg = fd.getAll("registration").filter(isUpload), auth = fd.getAll("authorisation").filter(isUpload);
    if (!reg.length) throw new UserError("Attach a document that proves the business exists.", { registration: "Attach at least one document." });
    if (reg.length + auth.length > 5) throw new UserError("Attach up to 5 documents.");
    const files: Parameters<typeof submitApplication>[3] = [];
    for (const f of reg) files.push({ kind: "Business registration", file: await savePrivateFile(f) });
    for (const f of auth) files.push({ kind: "Authorisation letter", file: await savePrivateFile(f) });
    await asSystem((db) => submitApplication(db, user, d, files));
    refresh();
    redirect("/seller/verification");
  });
}
export async function addDocument(_: FormState, fd: FormData) {
  return run(fd, z.object({ file: z.any() }), async () => {
    const s = await requireUser();
    if (!s.seller || s.seller.status === "suspended") throw new UserError("Documents cannot be added to this account.");
    const f = fd.get("file");
    if (!isUpload(f)) throw new UserError("Choose a file.", { file: "Choose a file." });
    await limit("document", 20, 3600, s.user.id);
    const file = await savePrivateFile(f);
    await asActor(await currentActor(), async (db) => {
      if ((await db.one<{ n: number }>(sql`SELECT count(*) AS n FROM seller_documents WHERE seller_id = ${s.seller!.id}`)).n >= 15) throw new UserError("This account already has 15 documents.");
      await db.run(sql`INSERT INTO seller_documents (seller_id, kind, file_name, storage_key, mime, size_bytes) VALUES (${s.seller!.id}, 'Additional document', ${file.name}, ${file.key}, ${file.mime}, ${file.size})`);
    });
    refresh();
    return "Document added.";
  });
}
const offerFields = { sku: optional(60), price: rupees.refine((n) => n > 0, "Enter a price above zero."), quantity: whole(0, 1_000_000), lowStock: whole(0, 1_000_000).default(0), note: z.string().trim().max(500, "Keep this under 500 characters.").default("") };
async function createOffer(db: Db, sellerId: string, productId: string, d: { sku: string | null; price: number; quantity: number; lowStock: number; note: string }, status: string) {
  const o = await db.maybe<{ id: string }>(sql`INSERT INTO seller_products (seller_id, product_id, sku, price_paise, seller_note, status) VALUES (${sellerId}, ${productId}, ${d.sku}, ${d.price}, ${d.note}, ${status}) ON CONFLICT DO NOTHING RETURNING id`);
  if (!o) throw new UserError("You already list this product. Open it to change the price or stock.", { productId: "You already list this product." });
  await db.run(sql`INSERT INTO inventory (seller_product_id, quantity, low_stock_threshold) VALUES (${o.id}, ${d.quantity}, ${d.lowStock})`);
  return o.id;
}
const statusOf = (intent: string) => (intent === "draft" ? "draft" : "pending");
export async function addExisting(_: FormState, fd: FormData) {
  return run(fd, z.object({ productId: z.uuid("Choose a product."), intent: z.string().default(""), ...offerFields }), async (d) => {
    const s = await me();
    const offerId = await asActor(s.actor, async (db) => {
      if (!(await db.maybe(sql`SELECT 1 FROM products WHERE id = ${d.productId} AND status = 'approved' AND kind = 'part'`))) throw new UserError("Choose a product from the catalogue.");
      const o = await createOffer(db, s.seller.id, d.productId, d, statusOf(d.intent));
      await audit(db, s.by, "listing.created", "seller_product", o, { price: d.price });
      return o;
    });
    refresh();
    redirect(`/seller/products/${offerId}?saved=1`);
  });
}
export async function addNew(_: FormState, fd: FormData) {
  return run(fd, productSchema.extend({ intent: z.string().default(""), ...offerFields }), async (d) => {
    const s = await me();
    await limit("new-product", 60, 3600, s.user.id);
    const imageKeys = await saveImages(fd);
    const offerId = await asActor(s.actor, async (db) => {
      const productId = await writeProduct(db, d, { sellerId: s.seller.id, status: statusOf(d.intent), by: s.by, byAdmin: false, imageKeys });
      return createOffer(db, s.seller.id, productId, d, statusOf(d.intent));
    });
    refresh();
    redirect(`/seller/products/${offerId}?saved=1`);
  });
}
/** Technical details can be changed by the seller who submitted them until they join the shared catalogue. */
export async function editProduct(_: FormState, fd: FormData) {
  return run(fd, productSchema.extend({ productId: id, intent: z.string().default("") }), async (d) => {
    const s = await me(), imageKeys = await saveImages(fd);
    await asActor(s.actor, async (db) => {
      const p = await db.maybe<{ status: string }>(sql`SELECT status FROM products WHERE id = ${d.productId} AND created_by_seller = ${s.seller.id} FOR UPDATE`);
      if (!p) throw new UserError("You can only edit products you submitted.");
      if (!["draft", "pending", "rejected"].includes(p.status)) throw new UserError("This product is in the shared catalogue now. Contact support to correct its details.");
      const status = statusOf(d.intent);
      await writeProduct(db, d, { productId: d.productId, sellerId: s.seller.id, status, by: s.by, byAdmin: false, imageKeys });
      if (status === "pending") await db.run(sql`UPDATE seller_products SET status = 'pending', review_note = NULL WHERE product_id = ${d.productId} AND seller_id = ${s.seller.id} AND status IN ('draft','rejected')`);
    });
    refresh();
    return statusOf(d.intent) === "pending" ? "Saved and sent for review." : "Draft saved.";
  });
}
export async function removeImage(_: FormState, fd: FormData) {
  return run(fd, z.object({ imageId: id }), async (d) => {
    const s = await me();
    const r = await asActor(s.actor, (db) => db.run(sql`DELETE FROM product_images i USING products p WHERE i.id = ${d.imageId} AND p.id = i.product_id AND p.created_by_seller = ${s.seller.id} AND p.status IN ('draft','pending','rejected')`));
    if (!r.rowCount) throw new UserError("This image cannot be removed.");
    refresh();
  });
}
export async function editOffer(_: FormState, fd: FormData) {
  return run(fd, z.object({ offerId: id, ...offerFields }), async (d) => {
    const s = await me();
    await changeOffer(s.actor, d.offerId, async (db) => {
      const old = await db.maybe<{ price_paise: number }>(sql`SELECT price_paise FROM seller_products WHERE id = ${d.offerId} AND seller_id = ${s.seller.id} FOR UPDATE`);
      if (!old) throw new UserError("This listing was not found.");
      await db.run(sql`UPDATE seller_products SET sku = ${d.sku}, price_paise = ${d.price}, seller_note = ${d.note}, updated_at = now() WHERE id = ${d.offerId}`);
      await setStock(db, d.offerId, d.quantity, d.lowStock);
      await audit(db, s.by, "listing.updated", "seller_product", d.offerId, { price: d.price, was: old.price_paise, quantity: d.quantity });
    });
    refresh();
    return "Listing saved.";
  });
}
async function setStock(db: Db, offerId: string, quantity: number, low: number) {
  const inv = await db.one<{ reserved: number }>(sql`SELECT reserved FROM inventory WHERE seller_product_id = ${offerId} FOR UPDATE`);
  if (quantity < inv.reserved) throw new UserError(`${inv.reserved} units are reserved for open orders, so stock cannot be lower than that.`, { quantity: `Enter ${inv.reserved} or more.` });
  await db.run(sql`UPDATE inventory SET quantity = ${quantity}, low_stock_threshold = ${low}, updated_at = now() WHERE seller_product_id = ${offerId}`);
}
export async function updateStock(_: FormState, fd: FormData) {
  return run(fd, z.object({ offerId: id, quantity: whole(0, 1_000_000), lowStock: whole(0, 1_000_000) }), async (d) => {
    const s = await me();
    await changeOffer(s.actor, d.offerId, async (db) => {
      if (!(await db.maybe(sql`SELECT 1 FROM seller_products WHERE id = ${d.offerId} AND seller_id = ${s.seller.id}`))) throw new UserError("This listing was not found.");
      await setStock(db, d.offerId, d.quantity, d.lowStock);
      await audit(db, s.by, "inventory.updated", "seller_product", d.offerId, { quantity: d.quantity });
    });
    refresh();
    return "Saved.";
  });
}
export async function updatePrice(_: FormState, fd: FormData) {
  return run(fd, z.object({ offerId: id, price: offerFields.price }), async (d) => {
    const s = await me();
    const offers = (db: Db) => db.maybe<{ deal: boolean; bulk: boolean }>(sql`SELECT deal_live(sp) AS deal, sp.bulk_min IS NOT NULL AS bulk FROM seller_products sp WHERE id = ${d.offerId}`);
    const ended = await changeOffer(s.actor, d.offerId, async (db) => {
      const before = await offers(db);
      if (!(await db.run(sql`UPDATE seller_products SET price_paise = ${d.price}, updated_at = now() WHERE id = ${d.offerId} AND seller_id = ${s.seller.id}`)).rowCount) throw new UserError("This listing was not found.");
      await audit(db, s.by, "price.updated", "seller_product", d.offerId, { price: d.price });
      const after = await offers(db);
      return (before?.deal && !after?.deal) || (before?.bulk && !after?.bulk);
    });
    refresh();
    return ended ? "Saved. An offer ended because your normal price is now as low." : "Saved.";
  });
}
export async function changeListing(_: FormState, fd: FormData) {
  return run(fd, z.object({ offerId: id, to: z.enum(["paused", "active", "pending"]) }), async (d) => {
    const s = await me(), from = { paused: ["active", "pending"], active: ["paused"], pending: ["draft", "rejected"] }[d.to];
    await asActor(s.actor, async (db) => {
      const o = await db.maybe<{ status: string; review_note: string | null; product_id: string; pstatus: string; mine: boolean }>(sql`SELECT sp.status, sp.review_note, sp.product_id, p.status AS pstatus, p.created_by_seller = ${s.seller.id} AS mine FROM seller_products sp JOIN products p ON p.id = sp.product_id WHERE sp.id = ${d.offerId} AND sp.seller_id = ${s.seller.id} FOR UPDATE OF sp`);
      if (!o || !from.includes(o.status)) throw new UserError("This listing cannot be changed that way right now.");
      // Pausing before approval is a withdrawal, so it returns to draft and cannot be resumed without review.
      const to = d.to === "paused" && o.status === "pending" ? "draft" : d.to;
      await db.run(sql`UPDATE seller_products SET status = ${to}, updated_at = now() WHERE id = ${d.offerId}`);
      if (d.to === "pending" && o.mine && ["draft", "rejected"].includes(o.pstatus)) await db.run(sql`UPDATE products SET status = 'pending', review_note = NULL WHERE id = ${o.product_id}`);
      await audit(db, s.by, `listing.${to}`, "seller_product", d.offerId, { from: o.status });
    });
    refresh();
  });
}
export async function sellerOrderAction(_: FormState, fd: FormData) {
  return run(fd, z.object({ id, to: z.enum(SELLER_ORDER_STATUSES), reason: z.string().trim().max(500).default(""), carrier: z.string().trim().max(80).default(""), tracking: z.string().trim().max(80).default(""), trackingUrl: optionalUrl }), async (d) => {
    const s = await requireSeller();
    if (d.to === "shipped" && (!d.carrier || !d.tracking)) throw new UserError("Enter the carrier and tracking number.", { ...(!d.carrier && { carrier: "Enter the carrier." }), ...(!d.tracking && { tracking: "Enter the tracking number." }) });
    await asSystem((db) => applyTransition(db, d.id, d.to, "seller", { id: s.user.id, email: s.user.email }, d, s.seller.id));
    refresh();
    return "Order updated.";
  });
}
export async function uploadInvoice(_: FormState, fd: FormData) {
  return run(fd, z.object({ id, number: text("the invoice number", 60), file: z.any() }), async (d) => {
    const s = await requireSeller(), f = fd.get("file");
    if (!isUpload(f)) throw new UserError("Choose the invoice PDF.", { file: "Choose the invoice PDF." });
    const file = await savePrivateFile(f, ["pdf"]);
    await asSystem(async (db) => {
      const r = await db.run(sql`INSERT INTO invoices (seller_order_id, invoice_number, storage_key) SELECT id, ${d.number}, ${file.key} FROM seller_orders WHERE id = ${d.id} AND seller_id = ${s.seller.id} AND status IN ('accepted','processing','shipped','delivered') ON CONFLICT (seller_order_id) DO UPDATE SET invoice_number = EXCLUDED.invoice_number, storage_key = EXCLUDED.storage_key`);
      if (!r.rowCount) throw new UserError("Accept the order before you add an invoice.");
      await audit(db, { id: s.user.id, email: s.user.email }, "invoice.uploaded", "seller_order", d.id, { number: d.number });
    });
    refresh();
    return "Invoice added. The customer can download it now.";
  });
}
export async function saveStore(_: FormState, fd: FormData) {
  return run(fd, z.object({ about: z.string().trim().max(1500).default(""), contactPerson: text("the contact person", 120), email, phone, website: optionalUrl }), async (d) => {
    const s = await me();
    await asActor(s.actor, (db) => db.run(sql`UPDATE sellers SET about = ${d.about}, contact_person = ${d.contactPerson}, email = ${d.email}, phone = ${d.phone}, website = ${d.website} WHERE id = ${s.seller.id}`));
    refresh();
    return "Store profile saved.";
  });
}
export async function saveMethod(_: FormState, fd: FormData) {
  return run(fd, z.object({ id: z.union([z.literal(""), id]).default(""), name: text("a name", 80), fee: rupees, freeOver: optionalRupees, note: z.string().trim().max(160).default(""), active: checked }), async (d) => {
    const s = await me();
    await asActor(s.actor, async (db) => {
      if (d.id) await db.run(sql`UPDATE shipping_methods SET name = ${d.name}, fee_paise = ${d.fee}, free_over_paise = ${d.freeOver}, note = ${d.note}, active = ${d.active} WHERE id = ${d.id} AND seller_id = ${s.seller.id}`);
      else await db.run(sql`INSERT INTO shipping_methods (seller_id, name, fee_paise, free_over_paise, note) VALUES (${s.seller.id}, ${d.name}, ${d.fee}, ${d.freeOver}, ${d.note})`);
    });
    refresh();
    return "Delivery method saved.";
  });
}
export async function savePayout(_: FormState, fd: FormData) {
  const schema = z.object({ holder: text("the account holder's name", 120), bank: text("the bank name", 120), ifsc, account_number: z.string().trim().regex(/^\d{6,18}$/, "Enter 6 to 18 digits."), account_number_repeat: z.string().trim() }).refine((d) => d.account_number === d.account_number_repeat, { path: ["account_number_repeat"], message: "The account numbers do not match." });
  return run(fd, schema, async (d) => {
    const s = await me();
    await asActor(s.actor, async (db) => {
      await db.run(sql`INSERT INTO seller_payout_accounts (seller_id, holder_name, bank_name, ifsc, account_encrypted, account_last4) VALUES (${s.seller.id}, ${d.holder}, ${d.bank}, ${d.ifsc}, ${encrypt(d.account_number)}, ${d.account_number.slice(-4)})
        ON CONFLICT (seller_id) DO UPDATE SET holder_name = EXCLUDED.holder_name, bank_name = EXCLUDED.bank_name, ifsc = EXCLUDED.ifsc, account_encrypted = EXCLUDED.account_encrypted, account_last4 = EXCLUDED.account_last4, updated_at = now()`);
      await audit(db, s.by, "payout_account.changed", "seller", s.seller.id, { last4: d.account_number.slice(-4) });
    });
    refresh();
    return "Payout account saved.";
  });
}
