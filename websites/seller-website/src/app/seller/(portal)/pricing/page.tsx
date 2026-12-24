import Link from "next/link";
import { asActor, sql } from "@/server/db";
import { LIVE_OFFER } from "@/server/catalogue";
import { currentActor, requireSeller } from "@/server/session";
import { updatePrice } from "@/actions/seller";
import { ActionForm, Field, Hidden, Submit } from "@/components/form";
import { inr, paiseToRupees } from "@/lib/format";

export const metadata = { title: "Pricing" };
export default async function Page() {
  const s = await requireSeller();
  const rows = await asActor(await currentActor(), (db) => db.many<{ id: string; name: string; mpn: string; price: number; other: number | null }>(sql`SELECT x.id, p.name, p.mpn, x.price_paise AS price, (SELECT min(sp.price_paise) FROM seller_products sp JOIN sellers s ON s.id = sp.seller_id JOIN inventory i ON i.seller_product_id = sp.id WHERE sp.product_id = p.id AND sp.seller_id <> ${s.seller.id} AND i.quantity > i.reserved AND ${LIVE_OFFER}) AS other FROM seller_products x JOIN products p ON p.id = x.product_id WHERE x.seller_id = ${s.seller.id} ORDER BY p.name`));
  return <><div><h1>Pricing</h1><p className="muted" style={{ marginTop: 6 }}>New prices apply to new orders at once. Orders already placed keep their price.</p></div>{!rows.length ? <div className="empty"><p>Add a product to set its price.</p><Link className="btn" href="/seller/products/new">Add a product</Link></div> : <ul className="panel list">{rows.map((r) => <li key={r.id} className="between"><div><Link href={`/seller/products/${r.id}`}>{r.name}</Link><p className="small muted">{r.mpn}. {r.other === null ? "No other seller has it in stock." : `Lowest price from another seller: ${inr(r.other)}`}</p></div><ActionForm action={updatePrice} className="inline"><Hidden offerId={r.id} /><div style={{ width: 150 }}><Field name="price" label="Price (₹)" inputMode="decimal" defaultValue={paiseToRupees(r.price)} /></div><Submit small tone="blue">Save</Submit></ActionForm></li>)}</ul>}</>;
}
