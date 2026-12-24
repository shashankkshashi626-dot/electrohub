"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { type FormState, run } from "@/server/action";
import { adminChange as admin } from "@/server/admin-db";
import { audit } from "@/server/audit";
import { asSystem, sql } from "@/server/db";
import { UserError } from "@/server/errors";
import { applyTransition, openRefund } from "@/server/orders";
import { processRefund } from "@/server/payments";
import { productSchema, reviewListing, reviewProduct, saveImages, writeProduct } from "@/server/products";
import { decideSeller } from "@/server/sellers";
import { reviewShared } from "@/server/shared-projects";
import { requireAdmin } from "@/server/session";
import { writeSettings } from "@/server/settings";
import { checked, email, httpsUrl, id, optional, rateBps, text, whole, many } from "@/lib/schemas";
import { SELLER_ORDER_STATUSES } from "@/lib/order-state";
import { slugify } from "@/lib/format";
import { KINDS } from "@/lib/resources";
import { ONLINE_METHODS } from "@/lib/payments";

const reason = z.string().trim().max(1000, "Keep this under 1,000 characters.").default("").transform((s) => s || null);

export async function sellerDecision(_: FormState, fd: FormData) {
  return run(fd, z.object({ id, to: z.enum(["approved", "rejected", "suspended"]), reason }), async (d) => { await admin((db, by) => decideSeller(db, d.id, d.to, d.reason, by)); return `Seller ${d.to}.`; });
}
export async function productDecision(_: FormState, fd: FormData) {
  return run(fd, z.object({ id, to: z.enum(["approved", "rejected", "removed"]), note: reason }), async (d) => { await admin((db, by) => reviewProduct(db, d.id, d.to, d.note, by)); return `Product ${d.to}.`; });
}
export async function listingDecision(_: FormState, fd: FormData) {
  return run(fd, z.object({ id, to: z.enum(["active", "rejected"]), note: reason }), async (d) => { await admin((db, by) => reviewListing(db, d.id, d.to, d.note, by)); return d.to === "active" ? "Listing approved." : "Listing rejected."; });
}
export async function projectDecision(_: FormState, fd: FormData) {
  return run(fd, z.object({ id, revision: whole(1, 1_000_000), to: z.enum(["approved", "rejected", "removed"]), note: reason }), async (d) => { await admin((db, by) => reviewShared(db, d.id, d.revision, d.to, d.note, by)); return { approved: "Project approved.", rejected: "Project rejected.", removed: "Project taken down." }[d.to]; });
}
export async function toggleFeatured(_: FormState, fd: FormData) {
  return run(fd, z.object({ id }), async (d) => { await admin(async (db, by) => { const p = await db.maybe<{ featured: boolean }>(sql`UPDATE products SET featured = NOT featured WHERE id = ${d.id} AND status = 'approved' RETURNING featured`); if (!p) throw new UserError("Only approved products can be featured."); await audit(db, by, p.featured ? "product.featured" : "product.unfeatured", "product", d.id); }); });
}
export async function adminSaveProduct(_: FormState, fd: FormData) {
  return run(fd, productSchema.extend({ productId: z.union([z.literal(""), id]).default("") }), async (d) => {
    await requireAdmin();
    const imageKeys = await saveImages(fd);
    const savedId = await admin(async (db, by) => {
      const old = d.productId ? await db.maybe<{ status: string }>(sql`SELECT status FROM products WHERE id = ${d.productId} FOR UPDATE`) : null;
      if (d.productId && !old) throw new UserError("This product was not found.");
      return writeProduct(db, d, { productId: d.productId || undefined, status: old?.status ?? "approved", by, byAdmin: true, imageKeys });
    });
    if (!d.productId) redirect(`/admin/products/${savedId}`);
    return "Product saved.";
  });
}
export async function adminRemoveImage(_: FormState, fd: FormData) {
  return run(fd, z.object({ imageId: id }), async (d) => { await admin(async (db, by) => { await db.run(sql`DELETE FROM product_images WHERE id = ${d.imageId}`); await audit(db, by, "product.image_removed", "product_image", d.imageId); }); });
}
export async function saveCategory(_: FormState, fd: FormData) {
  return run(fd, z.object({ id: z.union([z.literal(""), id]).default(""), name: text("a name", 80), description: text("a description", 240), sort: whole(0, 999).default(0), active: checked }), async (d) => {
    await admin(async (db, by) => {
      if (d.id) await db.run(sql`UPDATE categories SET name = ${d.name}, description = ${d.description}, sort = ${d.sort}, active = ${d.active} WHERE id = ${d.id}`);
      else if (!(await db.run(sql`INSERT INTO categories (slug, name, description, sort) VALUES (${slugify(d.name)}, ${d.name}, ${d.description}, ${d.sort}) ON CONFLICT DO NOTHING`)).rowCount) throw new UserError("A category with this name already exists.", { name: "Choose another name." });
      await audit(db, by, d.id ? "category.updated" : "category.created", "category", d.id || null, { name: d.name, active: d.active });
    });
    return "Category saved.";
  });
}
export async function adminOrderAction(_: FormState, fd: FormData) {
  return run(fd, z.object({ id, to: z.enum(SELLER_ORDER_STATUSES), reason: z.string().trim().max(500).default(""), carrier: z.string().trim().max(80).default(""), tracking: z.string().trim().max(80).default("") }), async (d) => { await admin((db, by) => applyTransition(db, d.id, d.to, "admin", by, d)); return "Order updated."; });
}
export async function refundDecision(_: FormState, fd: FormData) {
  return run(fd, z.object({ id, to: z.enum(["process", "reject"]), reference: optional(120), reason }), async (d) => {
    const { user } = await requireAdmin(), by = { id: user.id, email: user.email };
    if (d.to === "process") { await processRefund(d.id, by, d.reference); revalidatePath("/", "layout"); return "Refund handled."; }
    if (!d.reason) throw new UserError("Give a reason.", { reason: "Give a reason." });
    await admin(async (db) => {
      if (!(await db.run(sql`UPDATE refunds SET status = 'rejected', reference = ${d.reason}, resolved_at = now() WHERE id = ${d.id} AND status = 'requested'`)).rowCount) throw new UserError("This refund has already been handled.");
      await audit(db, by, "refund.rejected", "refund", d.id, { reason: d.reason });
    });
    return "Refund rejected.";
  });
}
/** Records cash that has actually reached the seller. It covers delivered parts of the order only. */
export async function recordCash(_: FormState, fd: FormData) {
  return run(fd, z.object({ id }), async (d) => {
    await admin(async (db, by) => {
      const p = await db.maybe<{ order_id: string }>(sql`SELECT order_id FROM payments WHERE id = ${d.id} AND provider = 'cod' AND status = 'created' FOR UPDATE`);
      if (!p) throw new UserError("This payment has already been recorded.");
      const t = await db.one<{ open: number; due: number }>(sql`SELECT count(*) FILTER (WHERE status NOT IN ('delivered','cancelled','return_requested','returned')) AS open, coalesce(sum(total_paise) FILTER (WHERE status IN ('delivered','return_requested','returned')), 0)::bigint AS due FROM seller_orders WHERE order_id = ${p.order_id}`);
      if (t.open || !t.due) throw new UserError("Record cash after every part of the order is delivered or cancelled.");
      await db.run(sql`UPDATE payments SET status = 'captured', amount_paise = ${t.due}, captured_at = now() WHERE id = ${d.id}`);
      for (const r of await db.many<{ id: string; customer_id: string; total_paise: number }>(sql`SELECT id, customer_id, total_paise FROM seller_orders WHERE order_id = ${p.order_id} AND status = 'returned'`)) await openRefund(db, p.order_id, r.id, r.customer_id, r.total_paise, "Item returned");
      await audit(db, by, "payment.cash_recorded", "payment", d.id, { amount: t.due });
    });
    return "Cash recorded.";
  });
}
export async function recordPayout(_: FormState, fd: FormData) {
  return run(fd, z.object({ sellerId: id, reference: text("the bank reference", 120), expected: whole(1, Number.MAX_SAFE_INTEGER) }), async (d) => {
    await admin(async (db, by) => {
      const rows = await db.many<{ id: string; net: number }>(sql`SELECT id, total_paise - coalesce(commission_paise, 0) AS net FROM seller_orders WHERE seller_id = ${d.sellerId} AND status = 'delivered' AND payment_method = 'razorpay' AND payout_id IS NULL FOR UPDATE`);
      const total = rows.reduce((a, r) => a + r.net, 0);
      if (total !== d.expected) throw new UserError("The amount due has changed. Check the new amount and record the payout again.");
      const p = await db.one<{ id: string }>(sql`INSERT INTO payouts (seller_id, amount_paise, reference, created_by) VALUES (${d.sellerId}, ${total}, ${d.reference}, ${by.id}) RETURNING id`);
      await db.run(sql`UPDATE seller_orders SET payout_id = ${p.id} WHERE id = ANY(${rows.map((r) => r.id)}::uuid[])`);
      await audit(db, by, "payout.recorded", "payout", p.id, { sellerId: d.sellerId, total, orders: rows.length });
    });
    return "Payout recorded.";
  });
}
export async function saveRate(_: FormState, fd: FormData) {
  return run(fd, z.object({ table: z.enum(["tax", "commission"]), categoryId: z.union([z.literal(""), id]).default(""), rate: rateBps }), async (d) => {
    await admin(async (db, by) => {
      const cat = d.categoryId || null;
      if (d.table === "tax") { await db.run(sql`DELETE FROM tax_rules WHERE category_id IS NOT DISTINCT FROM ${cat}::uuid`); await db.run(sql`INSERT INTO tax_rules (category_id, rate_bps) VALUES (${cat}, ${d.rate})`); }
      else { await db.run(sql`DELETE FROM commission_rules WHERE category_id IS NOT DISTINCT FROM ${cat}::uuid`); await db.run(sql`INSERT INTO commission_rules (category_id, rate_bps) VALUES (${cat}, ${d.rate})`); }
      await audit(db, by, `${d.table}_rate.saved`, "category", cat, { bps: d.rate });
    });
    return "Rate saved.";
  });
}
export async function deleteRate(_: FormState, fd: FormData) {
  return run(fd, z.object({ table: z.enum(["tax", "commission"]), id }), async (d) => {
    await admin(async (db, by) => {
      await db.run(d.table === "tax" ? sql`DELETE FROM tax_rules WHERE id = ${d.id}` : sql`DELETE FROM commission_rules WHERE id = ${d.id}`);
      await audit(db, by, `${d.table}_rate.deleted`, "rate", d.id);
    });
  });
}
export async function savePlatform(_: FormState, fd: FormData) {
  return run(fd, z.object({
    supportEmail: z.union([z.literal(""), email]).default(""), supportPhone: z.string().trim().max(40).default(""), businessAddress: z.string().trim().max(300).default(""),
    taxMode: z.enum(["off", "inclusive", "exclusive"]), codEnabled: checked, payMethods: many, returnWindowDays: z.union([z.literal("").transform(() => null), whole(0, 365)]).default(null),
  }), async ({ payMethods, ...rest }) => {
    const d = { ...rest, hiddenPay: ONLINE_METHODS.filter((m) => !payMethods.includes(m)) };
    await admin(async (db, by) => { await writeSettings(db, d); await audit(db, by, "settings.updated", "settings", null, d); });
    return "Settings saved.";
  });
}
export async function savePage(_: FormState, fd: FormData) {
  return run(fd, z.object({ slug: z.string().regex(/^[a-z-]{2,40}$/), title: text("a title", 120), body: text("the page text", 60000, 20), published: checked }), async (d) => {
    await admin(async (db, by) => { await db.run(sql`UPDATE content_pages SET title = ${d.title}, body = ${d.body}, is_draft = ${!d.published}, updated_at = now() WHERE slug = ${d.slug}`); await audit(db, by, "page.updated", "content_page", d.slug, { published: d.published }); });
    return d.published ? "Page published." : "Page saved as a draft.";
  });
}
export async function addResource(_: FormState, fd: FormData) {
  return run(fd, z.object({ kind: z.enum(Object.keys(KINDS) as [string, ...string[]], { error: "Choose a section." }), title: text("a title", 200), url: httpsUrl, publisher: text("the publisher", 120), description: z.string().trim().max(400).default(""), categoryId: z.union([z.literal("").transform(() => null), id]).default(null) }), async (d) => {
    await admin(async (db, by) => {
      if (!(await db.run(sql`INSERT INTO resources (kind, title, url, publisher, description, category_id) VALUES (${d.kind}, ${d.title}, ${d.url}, ${d.publisher}, ${d.description}, ${d.categoryId}) ON CONFLICT DO NOTHING`)).rowCount) throw new UserError("This link is already in the library.", { url: "Already in the library." });
      await audit(db, by, "resource.added", "resource", null, { url: d.url });
    });
    return "Resource added.";
  });
}
export async function deleteResource(_: FormState, fd: FormData) {
  return run(fd, z.object({ id }), async (d) => { await admin(async (db, by) => { await db.run(sql`DELETE FROM resources WHERE id = ${d.id}`); await audit(db, by, "resource.deleted", "resource", d.id); }); });
}
export async function resolveMessage(_: FormState, fd: FormData) {
  return run(fd, z.object({ id }), async (d) => { await admin((db) => db.run(sql`UPDATE contact_messages SET resolved_at = CASE WHEN resolved_at IS NULL THEN now() END WHERE id = ${d.id}`)); });
}
export async function toggleReview(_: FormState, fd: FormData) {
  return run(fd, z.object({ id }), async (d) => { await admin(async (db, by) => { const r = await db.maybe<{ hidden: boolean }>(sql`UPDATE reviews SET hidden = NOT hidden WHERE id = ${d.id} RETURNING hidden`); await audit(db, by, r?.hidden ? "review.hidden" : "review.shown", "review", d.id); }); });
}
export async function toggleUser(_: FormState, fd: FormData) {
  return run(fd, z.object({ id }), async (d) => {
    const { user } = await requireAdmin();
    if (d.id === user.id) throw new UserError("You cannot disable your own account.");
    await asSystem(async (db) => {
      const u = await db.maybe<{ status: string }>(sql`UPDATE users SET status = CASE status WHEN 'active' THEN 'disabled' ELSE 'active' END WHERE id = ${d.id} RETURNING status`);
      if (!u) throw new UserError("This account was not found.");
      if (u.status === "disabled") await db.run(sql`DELETE FROM sessions WHERE user_id = ${d.id}`);
      await audit(db, { id: user.id, email: user.email }, `user.${u.status}`, "user", d.id);
    });
    revalidatePath("/admin/customers");
  });
}
