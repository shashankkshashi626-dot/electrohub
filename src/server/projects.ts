import "server-only";
import { type Db, sql } from "./db";
import { LIVE_OFFER } from "./catalogue";

export type BomRow = { id: string; product_id: string; slug: string; name: string; mpn: string; manufacturer: string; quantity: number; group_name: string; designators: string; notes: string; price: number | null; listed: boolean; datasheet: string | null };
export type Project = { id: string; name: string; notes: string; updated_at: string; items: BomRow[] };
/** Prices come from the lowest live offer that has enough stock for the whole quantity. */
export async function projectDetail(db: Db, projectId: string, userId: string): Promise<Project | null> {
  const p = await db.maybe<Project>(sql`SELECT id, name, notes, updated_at FROM projects WHERE id = ${projectId} AND user_id = ${userId}`);
  if (!p) return null;
  p.items = await db.many<BomRow>(sql`
    SELECT b.id, b.product_id, p.slug, p.name, p.mpn, m.name AS manufacturer, b.quantity, b.group_name, b.designators, b.notes, p.status = 'approved' AS listed,
      (SELECT min(unit_price(sp, b.quantity)) FROM seller_products sp JOIN sellers s ON s.id = sp.seller_id JOIN inventory inv ON inv.seller_product_id = sp.id WHERE sp.product_id = p.id AND ${LIVE_OFFER} AND inv.quantity - inv.reserved >= b.quantity) AS price,
      (SELECT url FROM product_documents d WHERE d.product_id = p.id AND d.kind = 'datasheet' LIMIT 1) AS datasheet
    FROM bom_items b JOIN products p ON p.id = b.product_id JOIN manufacturers m ON m.id = p.manufacturer_id WHERE b.project_id = ${projectId} ORDER BY b.group_name, p.name`);
  return p;
}
export const bomCost = (items: BomRow[]) => {
  const priced = items.filter((i) => i.price !== null);
  return { total: priced.reduce((a, i) => a + i.price! * i.quantity, 0), priced: priced.length, all: items.length };
};
