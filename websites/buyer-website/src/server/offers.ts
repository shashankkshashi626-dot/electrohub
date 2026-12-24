import "server-only";
import { notify } from "./audit";
import { type Actor, asActor, asPublic, asSystem, type Db, sql } from "./db";
import { UserError } from "./errors";
import { LIVE_OFFER } from "./catalogue";
import { inr } from "@/lib/format";

/** The database refuses unfair offers (db/migrations/010_offers.sql). These are its reasons in plain words. */
const REASONS: Record<string, (low: number) => { field: string; text: string }> = {
  deal_not_active: () => ({ field: "offerId", text: "This listing is not on sale, so it cannot have an offer." }),
  deal_dates: () => ({ field: "ends", text: "Choose an end date within the next 30 days." }),
  deal_too_new: () => ({ field: "offerId", text: "This listing must be on sale for 7 days before it can have an offer, so customers can trust the usual price." }),
  deal_not_lower: (low) => ({ field: "price", text: `The offer price must be below ${inr(low)}, your lowest price in the last 30 days.` }),
  bulk_not_lower: (low) => ({ field: "price", text: `The price for larger quantities must be below your normal price of ${inr(low)}.` }),
};
export function offerError(e: unknown): never {
  const x = e as { code?: string; message?: string; detail?: string };
  const r = x?.code === "EH001" ? REASONS[x.message ?? ""]?.(Number(x.detail)) : undefined;
  if (!r) throw e;
  throw new UserError(r.text, { [r.field]: r.text });
}

type Seen = { price: number | null; in_stock: boolean };
/** What a customer sees: the lowest price for one unit that is in stock, across all sellers. */
const seen = (db: Db, productId: string) => db.one<Seen>(sql`
  SELECT min(unit_price(sp, 1)) AS price, count(*) > 0 AS in_stock FROM seller_products sp JOIN sellers s ON s.id = sp.seller_id JOIN inventory inv ON inv.seller_product_id = sp.id
  WHERE sp.product_id = ${productId} AND ${LIVE_OFFER} AND inv.quantity > inv.reserved`);

/** Tells everyone who saved the product when it costs less or can be bought again. An older unread message is replaced. */
async function tellSavers(db: Db, productId: string, before: Seen) {
  const now = await seen(db, productId);
  if (!now.in_stock || now.price === null) return;
  const back = !before.in_stock, cheaper = before.price !== null && now.price < before.price;
  if (!back && !cheaper) return;
  const p = await db.maybe<{ name: string; slug: string }>(sql`SELECT name, slug FROM products WHERE id = ${productId} AND status = 'approved' AND kind = 'part'`);
  if (!p) return;
  const href = `/products/${p.slug}`;
  for (const { user_id } of await db.many<{ user_id: string }>(sql`SELECT w.user_id FROM wishlist_items i JOIN wishlists w ON w.id = i.wishlist_id WHERE i.product_id = ${productId}`)) {
    await db.run(sql`DELETE FROM notifications WHERE user_id = ${user_id} AND href = ${href} AND read_at IS NULL`);
    await notify(db, user_id, `${back ? "Back in stock" : "Price drop"}: ${p.name}`, back ? `You can buy it again, from ${inr(now.price)}.` : `It now costs ${inr(now.price)}. It was ${inr(before.price!)}.`, href);
  }
}
/** Runs a seller's change to one listing, then sends any wishlist alerts it causes. */
export async function changeOffer<T>(actor: Actor, offerId: string, fn: (db: Db) => Promise<T>): Promise<T> {
  const before = await asPublic(async (db) => {
    const o = await db.maybe<{ product_id: string }>(sql`SELECT product_id FROM seller_products WHERE id = ${offerId}`);
    return o && { id: o.product_id, seen: await seen(db, o.product_id) };
  });
  const out = await asActor(actor, fn).catch(offerError);
  if (before) await asSystem((db) => tellSavers(db, before.id, before.seen));
  return out;
}

export type SellerOffer = {
  id: string; name: string; mpn: string; price: number; lowest: number | null; ready: boolean; ready_at: string | null;
  deal: number | null; was: number | null; ends: string | null; bulk_min: number | null; bulk_price: number | null;
};
export const sellerOffers = (db: Db, sellerId: string) => db.many<SellerOffer>(sql`
  SELECT sp.id, p.name, p.mpn, sp.price_paise AS price, lowest_price(sp.id) AS lowest, time_on_sale(sp.id) >= interval '7 days' AS ready, now() + interval '7 days' - time_on_sale(sp.id) AS ready_at,
    CASE WHEN deal_live(sp) THEN sp.deal_paise END AS deal, CASE WHEN deal_live(sp) THEN sp.deal_was_paise END AS was, CASE WHEN deal_live(sp) THEN sp.deal_ends_at END AS ends, sp.bulk_min, sp.bulk_paise AS bulk_price
  FROM seller_products sp JOIN products p ON p.id = sp.product_id WHERE sp.seller_id = ${sellerId} AND sp.status = 'active' AND p.status = 'approved' ORDER BY p.name`);

const own = async (db: Db, sellerId: string, change: ReturnType<typeof sql>, offerId: string) => {
  if (!(await db.run(sql`UPDATE seller_products SET ${change}, updated_at = now() WHERE id = ${offerId} AND seller_id = ${sellerId}`)).rowCount) throw new UserError("This listing was not found.");
};
export const setDeal = (db: Db, sellerId: string, offerId: string, price: number, ends: Date) => own(db, sellerId, sql`deal_paise = ${price}, deal_ends_at = ${ends}`, offerId);
export const endDeal = (db: Db, sellerId: string, offerId: string) => own(db, sellerId, sql`deal_paise = NULL`, offerId);
export const setBulk = (db: Db, sellerId: string, offerId: string, min: number, price: number) => own(db, sellerId, sql`bulk_min = ${min}, bulk_paise = ${price}`, offerId);
export const endBulk = (db: Db, sellerId: string, offerId: string) => own(db, sellerId, sql`bulk_min = NULL, bulk_paise = NULL`, offerId);
