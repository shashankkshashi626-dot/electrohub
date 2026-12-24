import "server-only";
import { type Db, sql } from "./db";

export const PERIODS: [string, string][] = [["30", "30 days"], ["90", "90 days"], ["365", "12 months"]];
export const periodOf = (v: string | undefined) => (PERIODS.some(([p]) => p === v) ? Number(v) : 30);
const scope = (sellerId?: string) => (sellerId ? sql`o.seller_id = ${sellerId}` : sql`true`);
const since = (days: number) => sql`o.created_at > now() - make_interval(days => ${days}) AND o.status NOT IN ('awaiting_payment','cancelled','returned')`;

export const salesByDay = (db: Db, days: number, sellerId?: string) => db.many<{ day: string; orders: number; total: number }>(sql`
  SELECT to_char(o.created_at AT TIME ZONE 'Asia/Kolkata', ${days > 90 ? "YYYY-MM" : "YYYY-MM-DD"}) AS day, count(*) AS orders, sum(o.total_paise)::bigint AS total FROM seller_orders o WHERE ${scope(sellerId)} AND ${since(days)} GROUP BY 1 ORDER BY 1 DESC`);
export const topProducts = (db: Db, days: number, sellerId?: string) => db.many<{ name: string; mpn: string; units: number; total: number }>(sql`
  SELECT i.product_name AS name, i.mpn, sum(i.quantity) AS units, sum(i.unit_price_paise * i.quantity)::bigint AS total FROM order_items i JOIN seller_orders o ON o.id = i.seller_order_id WHERE ${scope(sellerId)} AND ${since(days)} GROUP BY 1, 2 ORDER BY 4 DESC LIMIT 15`);
export const topSellers = (db: Db, days: number) => db.many<{ name: string; orders: number; total: number; commission: number }>(sql`
  SELECT s.business_name AS name, count(*) AS orders, sum(o.total_paise)::bigint AS total, coalesce(sum(o.commission_paise), 0)::bigint AS commission FROM seller_orders o JOIN sellers s ON s.id = o.seller_id WHERE ${since(days)} GROUP BY 1 ORDER BY 3 DESC LIMIT 15`);
export type ReportRow = { order_number: string; created_at: Date; seller: string; status: string; payment_method: string; state: string; mpn: string; product_name: string; sku: string | null; quantity: number; unit: number; tax_bps: number | null; tax: number; line: number };
export const reportRows = (db: Db, days: number, sellerId?: string) => db.many<ReportRow>(sql`
  SELECT o.order_number, o.created_at, s.business_name AS seller, o.status, o.payment_method, o.ship_to->>'state' AS state, i.mpn, i.product_name, i.sku, i.quantity, i.unit_price_paise AS unit, i.tax_bps, i.tax_paise AS tax, i.line_total_paise AS line
  FROM order_items i JOIN seller_orders o ON o.id = i.seller_order_id JOIN sellers s ON s.id = o.seller_id WHERE ${scope(sellerId)} AND o.status <> 'awaiting_payment' AND o.created_at > now() - make_interval(days => ${days}) ORDER BY o.created_at, o.order_number LIMIT 50000`);
export const reportCsv = (rows: ReportRow[]): (string | number | null)[][] => [
  ["Order", "Date", "Seller", "Status", "Payment", "Delivery state", "Part number", "Product", "SKU", "Quantity", "Unit price (INR)", "Tax rate (%)", "Tax (INR)", "Line total (INR)"],
  ...rows.map((r) => [r.order_number, new Date(r.created_at).toISOString(), r.seller, r.status, r.payment_method, r.state, r.mpn, r.product_name, r.sku, r.quantity, r.unit / 100, r.tax_bps === null ? "" : r.tax_bps / 100, r.tax / 100, r.line / 100])];
