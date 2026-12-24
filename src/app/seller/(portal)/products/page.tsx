import Link from "next/link";
import { asActor, sql } from "@/server/db";
import { currentActor, requireSeller } from "@/server/session";
import { Pill, Table, Tabs } from "@/components/ui";
import { inr } from "@/lib/format";

export const metadata = { title: "Your products" };
export default async function Page({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const s = await requireSeller(), { status = "" } = await searchParams;
  const rows = await asActor(await currentActor(), (db) => db.many<{ id: string; name: string; mpn: string; sku: string | null; status: string; price_paise: number; left: number; review_note: string | null }>(sql`SELECT sp.id, p.name, p.mpn, sp.sku, sp.status, sp.price_paise, i.quantity - i.reserved AS left, coalesce(sp.review_note, p.review_note) AS review_note FROM seller_products sp JOIN products p ON p.id = sp.product_id JOIN inventory i ON i.seller_product_id = sp.id WHERE sp.seller_id = ${s.seller.id} AND (${status} = '' OR sp.status = ${status}) ORDER BY sp.updated_at DESC LIMIT 500`));
  return <><div className="between"><h1>Products</h1><Link className="btn" href="/seller/products/new">Add a product</Link></div><Tabs base="/seller/products" current={status} items={[["", "All"], ["active", "Active"], ["pending", "Pending approval"], ["paused", "Paused"], ["draft", "Drafts"], ["rejected", "Rejected"]]} />
    <Table caption="Your listings" head={["Product", "SKU", ["Price", "num"], ["Available", "num"], "Status", ""]} empty="No listings here. Add a product to start selling." rows={rows.map((r) => ({ key: r.id, cells: [<span key="n"><Link href={`/seller/products/${r.id}`}>{r.name}</Link><p className="small muted">{r.mpn}</p>{r.status === "rejected" && r.review_note && <p className="small error">{r.review_note}</p>}</span>, r.sku ?? "None", inr(r.price_paise), r.left, <Pill key="s" status={r.status} />, <Link key="e" href={`/seller/products/${r.id}`}>Edit</Link>] }))} /></>;
}
