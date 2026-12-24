import Link from "next/link";
import { asActor, sql } from "@/server/db";
import { sellerFigures } from "@/server/sellers";
import { currentActor, requireSeller } from "@/server/session";
import { SellerOrders, type SellerOrderRow, sellerOrderRows } from "@/components/seller-orders";
import { Stats } from "@/components/ui";
import { OrderStages, Queue } from "@/components/workspace";
import { dateTime, inr } from "@/lib/format";
import { siteLink } from "@/lib/sites";

export const metadata = { title: { absolute: "Dashboard | Ohmnest Seller" } };
export default async function Page() {
  const s = await requireSeller();
  const d = await asActor(await currentActor(), async (db) => ({ f: await sellerFigures(db, s.seller.id), methods: (await db.one<{ n: number }>(sql`SELECT count(*) AS n FROM shipping_methods WHERE seller_id = ${s.seller.id} AND active`)).n, orders: (await sellerOrderRows(db, s.seller.id)).slice(0, 5) as SellerOrderRow[],
    stages: await db.many<{ status: string; n: number }>(sql`SELECT status, count(*) AS n FROM seller_orders WHERE seller_id = ${s.seller.id} GROUP BY status`),
    rejected: (await db.one<{ n: number }>(sql`SELECT count(*) AS n FROM seller_products WHERE seller_id = ${s.seller.id} AND status = 'rejected'`)).n,
    low: await db.many<{ id: string; name: string; left: number }>(sql`SELECT sp.id, p.name, i.quantity - i.reserved AS left FROM seller_products sp JOIN inventory i ON i.seller_product_id = sp.id JOIN products p ON p.id = sp.product_id WHERE sp.seller_id = ${s.seller.id} AND sp.status IN ('active','paused') AND i.quantity - i.reserved <= i.low_stock_threshold ORDER BY 3 LIMIT 6`),
    recent: await db.many<{ title: string; href: string | null; created_at: string }>(sql`SELECT title, href, created_at FROM notifications WHERE user_id = ${s.user.id} ORDER BY created_at DESC LIMIT 6`) }));
  const { f } = d, at = (x: string) => d.stages.find((r) => r.status === x)?.n ?? 0;
  return <><div className="between"><h1>{s.seller.name}</h1><Link className="btn" href="/seller/products/new">Add a product</Link></div>
    {!d.methods && <div className="notice warn"><p><b>Add a delivery method to start selling.</b> Your offers stay hidden until customers can choose how items are delivered.</p><Link className="btn small" href="/seller/settings">Set up delivery</Link></div>}
    <Queue empty="You are up to date. New orders, returns and stock alerts appear here." items={[
      [at("new"), "new order to accept", "new orders to accept", "/seller/orders?status=new"], [at("accepted") + at("processing"), "order to ship", "orders to ship", "/seller/orders"], [at("return_requested"), "return to answer", "returns to answer", "/seller/orders?status=return_requested"], [f.low, "listing low on stock", "listings low on stock", "/seller/inventory"], [d.rejected, "listing to correct", "listings to correct", "/seller/products?status=rejected"]]} />
    <section className="panel"><div className="between"><h2>Orders by stage</h2><Link href="/seller/orders">All orders</Link></div><OrderStages base="/seller/orders" counts={d.stages} others={["return_requested", "returned", "cancelled"]} /></section>
    <Stats items={[{ label: "Revenue from delivered orders", value: inr(f.revenue), href: "/seller/analytics" }, { label: "Orders", value: f.orders, href: "/seller/orders" }, { label: "Active listings", value: `${f.active} of ${f.listed}`, href: "/seller/products" }, { label: "Waiting for approval", value: f.pending, href: "/seller/products?status=pending" }]} />
    <h2>Latest orders</h2><SellerOrders rows={d.orders} />
    <div className="split"><section className="panel"><h2>Low stock</h2>{d.low.length ? <ul className="list">{d.low.map((l) => <li key={l.id} className="between"><Link href={`/seller/products/${l.id}`}>{l.name}</Link><b>{l.left} left</b></li>)}</ul> : <p className="muted">No listing is at or below its alert level.</p>}</section>
      <section className="panel"><h2>Recent activity</h2>{d.recent.length ? <ul className="list">{d.recent.map((r, i) => <li key={i}>{r.href ? <Link href={siteLink(r.href)}>{r.title}</Link> : r.title}<p className="small muted">{dateTime(r.created_at)}</p></li>)}</ul> : <p className="muted">Reviews, orders and returns will appear here.</p>}</section></div></>;
}