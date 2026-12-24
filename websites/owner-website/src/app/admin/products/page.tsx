import Link from "next/link";
import { adminDb } from "@/server/admin-db";
import { sql } from "@/server/db";
import { listingDecision, toggleFeatured } from "@/actions/admin";
import { ActionForm, Field, Hidden, Submit } from "@/components/form";
import { Pill, Table, Tabs } from "@/components/ui";
import { inr } from "@/lib/format";
import { siteLink } from "@/lib/sites";

export const metadata = { title: "Product management" };
export default async function Page({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status = "" } = await searchParams;
  const d = await adminDb(async (db) => ({
    products: await db.many<{ id: string; name: string; mpn: string; maker: string; category: string; status: string; featured: boolean; offers: number; seller: string | null }>(sql`SELECT p.id, p.name, p.mpn, m.name AS maker, c.name AS category, p.status, p.featured, s.business_name AS seller, (SELECT count(*) FROM seller_products x WHERE x.product_id = p.id AND x.status = 'active') AS offers FROM products p JOIN manufacturers m ON m.id = p.manufacturer_id JOIN categories c ON c.id = p.category_id LEFT JOIN sellers s ON s.id = p.created_by_seller WHERE p.kind = 'part' AND ((${status} = '' AND p.status <> 'draft') OR p.status = ${status}) ORDER BY (p.status = 'pending') DESC, p.name LIMIT 500`),
    listings: await db.many<{ id: string; name: string; mpn: string; slug: string; seller: string; price_paise: number; quantity: number; seller_note: string }>(sql`SELECT sp.id, p.name, p.mpn, p.slug, s.business_name AS seller, sp.price_paise, i.quantity, sp.seller_note FROM seller_products sp JOIN products p ON p.id = sp.product_id JOIN sellers s ON s.id = sp.seller_id JOIN inventory i ON i.seller_product_id = sp.id WHERE sp.status = 'pending' AND p.status = 'approved' ORDER BY sp.updated_at`) }));
  return <><div className="between"><h1>Products</h1><Link className="btn" href="/admin/products/new">Add a product</Link></div>
    {d.listings.length > 0 && <section className="panel"><h2>Offers waiting for approval</h2><ul className="list">{d.listings.map((l) => <li key={l.id} className="stack" style={{ gap: 8 }}><div className="between"><div><Link href={siteLink(`/products/${l.slug}`)}>{l.name}</Link><p className="small muted">{l.seller}, {l.quantity} in stock{l.seller_note && `. Note: ${l.seller_note}`}</p></div><b>{inr(l.price_paise)}</b></div><div className="row"><ActionForm action={listingDecision} className="inline"><Hidden id={l.id} to="active" /><Submit small>Approve offer</Submit></ActionForm><details><summary className="small">Reject</summary><ActionForm action={listingDecision}><Hidden id={l.id} to="rejected" /><Field name="note" label="Reason" hint="The seller will see this." /><div><Submit small tone="danger">Reject offer</Submit></div></ActionForm></details></div></li>)}</ul></section>}
    <Tabs base="/admin/products" current={status} items={[["", "All"], ["pending", "Pending approval"], ["approved", "Approved"], ["rejected", "Rejected"], ["removed", "Removed"]]} />
    <Table caption="Product records" head={["Product", "Category", ["Live offers", "num"], "Status", "Featured"]} empty="No product records here." rows={d.products.map((p) => ({ key: p.id, cells: [<span key="n"><Link href={`/admin/products/${p.id}`}>{p.name}</Link><p className="small muted">{p.maker} {p.mpn}{p.seller && `, submitted by ${p.seller}`}</p></span>, p.category, p.offers, <Pill key="s" status={p.status} />, p.status === "approved" ? <ActionForm key="f" action={toggleFeatured} className="inline"><Hidden id={p.id} /><Submit tone="link">{p.featured ? "Remove from featured" : "Feature"}</Submit></ActionForm> : ""] }))} /></>;
}
