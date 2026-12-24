import "server-only";
import { slugify } from "@/lib/format";
import { audit, type AuditActor, notify } from "./audit";
import { type Db, sql } from "./db";
import { UserError } from "./errors";

export type Application = { businessName: string; contactPerson: string; email: string; phone: string; address: string; state: string; city: string; pin: string; gstin: string | null; businessType: string; website: string | null; categories: string[] };
export type StoredFile = { key: string; mime: string; size: number; name: string };

/** Creates or resends an application. It always ends as pending: only an administrator can approve. */
export async function submitApplication(db: Db, user: { id: string; email: string }, a: Application, files: { kind: string; file: StoredFile }[]) {
  const old = await db.maybe<{ id: string; status: string }>(sql`SELECT id, status FROM sellers WHERE user_id = ${user.id} FOR UPDATE`);
  if (old && old.status !== "rejected") throw new UserError(old.status === "pending" ? "Your application is already being reviewed." : "This account already has a seller profile.");
  let sellerId = old?.id;
  if (sellerId) await db.run(sql`UPDATE sellers SET business_name = ${a.businessName}, contact_person = ${a.contactPerson}, email = ${a.email}, phone = ${a.phone}, address = ${a.address}, city = ${a.city}, state = ${a.state}, pin = ${a.pin}, gstin = ${a.gstin}, business_type = ${a.businessType}, website = ${a.website}, status = 'pending', status_reason = NULL WHERE id = ${sellerId}`);
  else {
    const base = slugify(a.businessName);
    let slug = base;
    for (let n = 2; await db.maybe(sql`SELECT 1 FROM sellers WHERE slug = ${slug}`); n++) slug = `${base}-${n}`;
    sellerId = (await db.one<{ id: string }>(sql`INSERT INTO sellers (user_id, slug, business_name, contact_person, email, phone, address, city, state, pin, gstin, business_type, website)
      VALUES (${user.id}, ${slug}, ${a.businessName}, ${a.contactPerson}, ${a.email}, ${a.phone}, ${a.address}, ${a.city}, ${a.state}, ${a.pin}, ${a.gstin}, ${a.businessType}, ${a.website}) RETURNING id`)).id;
  }
  await db.run(sql`DELETE FROM seller_categories WHERE seller_id = ${sellerId}`);
  await db.run(sql`INSERT INTO seller_categories (seller_id, category_id) SELECT ${sellerId}, id FROM categories WHERE id = ANY(${a.categories}::uuid[])`);
  for (const f of files) await db.run(sql`INSERT INTO seller_documents (seller_id, kind, file_name, storage_key, mime, size_bytes) VALUES (${sellerId}, ${f.kind}, ${f.file.name}, ${f.file.key}, ${f.file.mime}, ${f.file.size})`);
  await audit(db, user, old ? "seller.reapplied" : "seller.applied", "seller", sellerId, { business: a.businessName });
  for (const admin of await db.many<{ id: string }>(sql`SELECT id FROM users WHERE role = 'admin' AND status = 'active'`)) await notify(db, admin.id, "New supplier application", a.businessName, `/admin/sellers/${sellerId}`);
  return sellerId;
}
export async function decideSeller(db: Db, sellerId: string, to: "approved" | "rejected" | "suspended", reason: string | null, by: NonNullable<AuditActor>) {
  const s = await db.maybe<{ user_id: string; status: string; business_name: string }>(sql`SELECT user_id, status, business_name FROM sellers WHERE id = ${sellerId} FOR UPDATE`);
  if (!s) throw new UserError("This seller was not found.");
  const allowed: Record<string, string[]> = { pending: ["approved", "rejected"], approved: ["suspended"], suspended: ["approved"], rejected: [] };
  if (!allowed[s.status].includes(to)) throw new UserError(`A ${s.status} seller cannot be changed to ${to}.`);
  if (to !== "approved" && !reason) throw new UserError("Give a reason. The seller will see it.", { reason: "Give a reason." });
  await db.run(sql`UPDATE sellers SET status = ${to}, status_reason = ${to === "approved" ? null : reason}, reviewed_by = ${by.id}, reviewed_at = now() WHERE id = ${sellerId}`);
  await db.run(sql`UPDATE users SET role = ${to === "approved" ? "seller" : "customer"} WHERE id = ${s.user_id} AND role <> 'admin'`);
  await notify(db, s.user_id, { approved: "Your supplier account is approved", rejected: "Your supplier application needs changes", suspended: "Your supplier account is suspended" }[to], reason ?? "Set up a delivery method, then add your first listing.", to === "approved" ? "/seller" : "/seller/verification");
  await audit(db, by, `seller.${to}`, "seller", sellerId, { from: s.status, reason });
}

/** Everything here is computed from order and refund records. */
export async function sellerFigures(db: Db, sellerId: string) {
  return db.one<{ listed: number; active: number; pending: number; low: number; orders: number; open: number; revenue: number; units: number; commission: number; payable: number; paid: number }>(sql`
    SELECT (SELECT count(*) FROM seller_products WHERE seller_id = ${sellerId}) AS listed,
      (SELECT count(*) FROM seller_products WHERE seller_id = ${sellerId} AND status = 'active') AS active,
      (SELECT count(*) FROM seller_products WHERE seller_id = ${sellerId} AND status = 'pending') AS pending,
      (SELECT count(*) FROM seller_products sp JOIN inventory i ON i.seller_product_id = sp.id WHERE sp.seller_id = ${sellerId} AND sp.status IN ('active','paused') AND i.quantity - i.reserved <= i.low_stock_threshold) AS low,
      count(*) AS orders, count(*) FILTER (WHERE status IN ('new','accepted','processing','return_requested')) AS open,
      coalesce(sum(total_paise) FILTER (WHERE status = 'delivered'), 0)::bigint AS revenue,
      (SELECT coalesce(sum(oi.quantity), 0) FROM order_items oi JOIN seller_orders o ON o.id = oi.seller_order_id WHERE oi.seller_id = ${sellerId} AND o.status = 'delivered') AS units,
      coalesce(sum(commission_paise) FILTER (WHERE status = 'delivered'), 0)::bigint AS commission,
      coalesce(sum(total_paise - coalesce(commission_paise, 0)) FILTER (WHERE status = 'delivered' AND payment_method = 'razorpay' AND payout_id IS NULL), 0)::bigint AS payable,
      (SELECT coalesce(sum(amount_paise), 0)::bigint FROM payouts WHERE seller_id = ${sellerId}) AS paid
    FROM seller_orders WHERE seller_id = ${sellerId} AND status <> 'awaiting_payment'`);
}
