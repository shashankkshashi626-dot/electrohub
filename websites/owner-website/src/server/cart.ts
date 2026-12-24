import "server-only";
import { type Actor, type Db, sql } from "./db";
import { LIVE_OFFER, type Saving, SAVING } from "./catalogue";
import { UserError } from "./errors";

async function cartId(db: Db, a: Actor): Promise<string> {
  if (a.userId) return (await db.one<{ id: string }>(sql`INSERT INTO carts (user_id) VALUES (${a.userId}) ON CONFLICT (user_id) DO UPDATE SET updated_at = now() RETURNING id`)).id;
  if (a.guest) return (await db.one<{ id: string }>(sql`INSERT INTO carts (guest_hash) VALUES (${a.guest}) ON CONFLICT (guest_hash) DO UPDATE SET updated_at = now() RETURNING id`)).id;
  throw new Error("No cart owner");
}
const mine = (a: Actor) => (a.userId ? sql`c.user_id = ${a.userId}` : sql`c.guest_hash = ${a.guest ?? ""}`);

/** "price" is per unit at this quantity. "usual" is what a unit costs without the offer. */
export type CartLine = Saving & {
  offer_id: string; product_id: string; slug: string; name: string; mpn: string; sku: string | null; image: string | null; image_alt: string | null; category_id: string;
  seller_id: string; seller: string; price: number; usual: number; quantity: number; available: number; live: boolean;
};
export const cartLines = (db: Db, a: Actor) => db.many<CartLine>(sql`
  SELECT sp.id AS offer_id, p.id AS product_id, p.slug, p.name, p.mpn, sp.sku, img.url AS image, img.alt AS image_alt, p.category_id, s.id AS seller_id, s.business_name AS seller,
    unit_price(sp, i.quantity) AS price, CASE WHEN deal_live(sp) THEN sp.deal_was_paise ELSE sp.price_paise END AS usual, ${SAVING}, i.quantity, inv.quantity - inv.reserved AS available, (${LIVE_OFFER} AND p.status = 'approved') AS live
  FROM carts c JOIN cart_items i ON i.cart_id = c.id JOIN seller_products sp ON sp.id = i.seller_product_id JOIN products p ON p.id = sp.product_id
  JOIN sellers s ON s.id = sp.seller_id JOIN inventory inv ON inv.seller_product_id = sp.id
  LEFT JOIN LATERAL (SELECT url, alt FROM product_images g WHERE g.product_id = p.id ORDER BY (kind = 'photo') DESC, sort LIMIT 1) img ON true
  WHERE ${mine(a)} ORDER BY s.business_name, i.added_at`);
export const cartCount = async (db: Db, a: Actor) =>
  (await db.one<{ n: number }>(sql`SELECT coalesce(sum(i.quantity), 0) AS n FROM carts c JOIN cart_items i ON i.cart_id = c.id WHERE ${mine(a)}`)).n;

export async function addToCart(db: Db, a: Actor, offerId: string, quantity: number) {
  const offer = await db.maybe<{ available: number }>(sql`
    SELECT inv.quantity - inv.reserved AS available FROM seller_products sp JOIN sellers s ON s.id = sp.seller_id JOIN inventory inv ON inv.seller_product_id = sp.id
    JOIN products p ON p.id = sp.product_id WHERE sp.id = ${offerId} AND p.status = 'approved' AND ${LIVE_OFFER}`);
  if (!offer) throw new UserError("This offer is no longer available.");
  if (offer.available < 1) throw new UserError("This offer is out of stock.");
  const id = await cartId(db, a);
  const held = (await db.maybe<{ quantity: number }>(sql`SELECT quantity FROM cart_items WHERE cart_id = ${id} AND seller_product_id = ${offerId}`))?.quantity ?? 0;
  if (held + quantity > offer.available) throw new UserError(`Only ${offer.available} in stock${held ? `, and ${held} already in your cart` : ""}.`);
  await db.run(sql`INSERT INTO cart_items (cart_id, seller_product_id, quantity) VALUES (${id}, ${offerId}, ${quantity})
    ON CONFLICT (cart_id, seller_product_id) DO UPDATE SET quantity = cart_items.quantity + EXCLUDED.quantity`);
}
export async function setQuantity(db: Db, a: Actor, offerId: string, quantity: number) {
  const line = (await cartLines(db, a)).find((l) => l.offer_id === offerId);
  if (!line) throw new UserError("This item is no longer in your cart.");
  if (quantity > line.available) throw new UserError(line.available > 0 ? `Only ${line.available} in stock.` : "This item is out of stock. Remove it to continue.");
  await db.run(sql`UPDATE cart_items i SET quantity = ${quantity} FROM carts c WHERE c.id = i.cart_id AND i.seller_product_id = ${offerId} AND ${mine(a)}`);
}
export const removeFromCart = (db: Db, a: Actor, offerId: string) =>
  db.run(sql`DELETE FROM cart_items i USING carts c WHERE c.id = i.cart_id AND i.seller_product_id = ${offerId} AND ${mine(a)}`);
