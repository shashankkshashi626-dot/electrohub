import Link from "next/link";
import { asActor, sql } from "@/server/db";
import { currentActor, requireSeller } from "@/server/session";
import { updateStock } from "@/actions/seller";
import { ActionForm, Field, Hidden, Submit } from "@/components/form";

export const metadata = { title: "Inventory" };
export default async function Page() {
  const s = await requireSeller();
  const rows = await asActor(await currentActor(), (db) => db.many<{ id: string; name: string; mpn: string; quantity: number; reserved: number; low: number; status: string }>(sql`SELECT sp.id, p.name, p.mpn, i.quantity, i.reserved, i.low_stock_threshold AS low, sp.status FROM seller_products sp JOIN products p ON p.id = sp.product_id JOIN inventory i ON i.seller_product_id = sp.id WHERE sp.seller_id = ${s.seller.id} ORDER BY (i.quantity - i.reserved <= i.low_stock_threshold) DESC, p.name`));
  return <><div><h1>Inventory</h1><p className="muted" style={{ marginTop: 6 }}>Available stock is the quantity you hold minus units reserved for open orders.</p></div>{!rows.length ? <div className="empty"><p>Add a product to manage its stock.</p><Link className="btn" href="/seller/products/new">Add a product</Link></div> : <ul className="panel list">{rows.map((r) => { const left = r.quantity - r.reserved, low = left <= r.low && ["active", "paused"].includes(r.status); return (
    <li key={r.id} className="between"><div><Link href={`/seller/products/${r.id}`}>{r.name}</Link><p className="small muted">{r.mpn}</p><p className={low ? "stock out" : "small"}>{left} available, {r.reserved} reserved{low && ". Low stock"}</p></div>
      <ActionForm action={updateStock} className="inline"><Hidden offerId={r.id} /><div style={{ width: 110 }}><Field name="quantity" label="Quantity" type="number" min={r.reserved} defaultValue={r.quantity} /></div><div style={{ width: 110 }}><Field name="lowStock" label="Alert at" type="number" min={0} defaultValue={r.low} /></div><Submit small tone="blue">Save</Submit></ActionForm></li>); })}</ul>}</>;
}
