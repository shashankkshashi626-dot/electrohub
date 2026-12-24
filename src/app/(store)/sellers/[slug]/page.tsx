import type { Metadata } from "next";
import { readCompare } from "@/actions/preferences";
import { notFound } from "next/navigation";
import { asPublic, sql } from "@/server/db";
import { cards, LIVE_OFFER } from "@/server/catalogue";
import { Grid } from "@/components/product-card";
import { Empty } from "@/components/ui";
import { date, inr } from "@/lib/format";

type P = { params: Promise<{ slug: string }> };
type Row = { id: string; business_name: string; about: string; city: string; state: string; business_type: string; reviewed_at: string };
const load = async (slug: string) => asPublic((db) => db.maybe<Row>(sql`SELECT id, business_name, about, city, state, business_type, reviewed_at FROM sellers WHERE slug = ${slug} AND status = 'approved'`));
export async function generateMetadata({ params }: P): Promise<Metadata> { const s = await load((await params).slug); return s ? { title: s.business_name, description: `Electronic components sold by ${s.business_name}.` } : {}; }
export default async function Page({ params }: P) {
  const { slug } = await params, s = await load(slug);
  if (!s) notFound();
  const [items, methods, comparing] = await Promise.all([
    asPublic((db) => cards(db, sql`EXISTS (SELECT 1 FROM seller_products sp JOIN sellers s ON s.id = sp.seller_id WHERE sp.product_id = p.id AND s.id = ${s.id} AND ${LIVE_OFFER})`, sql`p.name`, 60)),
    asPublic((db) => db.many<{ name: string; fee: number; free: number | null; note: string }>(sql`SELECT name, fee_paise AS fee, free_over_paise AS free, note FROM shipping_methods WHERE seller_id = ${s.id} AND active ORDER BY fee_paise`)), readCompare()]);
  return (
    <div className="wrap page stack"><h1>{s.business_name}</h1>
      <dl className="facts"><dt>Business type</dt><dd>{s.business_type}</dd><dt>Location</dt><dd>{s.city}, {s.state}</dd><dt>Approved seller since</dt><dd>{date(s.reviewed_at)}</dd>{methods.length > 0 && <><dt>Delivery</dt><dd>{methods.map((m) => <p key={m.name}>{m.name}: {m.fee ? inr(m.fee) : "free"}{m.free && m.fee ? `, free over ${inr(m.free)}` : ""}{m.note && `. ${m.note}`}</p>)}</dd></>}</dl>
      {s.about && <p className="prose">{s.about}</p>}
      <h2>Products from this seller</h2>{items.length ? <Grid items={items} comparing={comparing} /> : <Empty title="Nothing for sale right now"><p>This seller has no active listings.</p></Empty>}
      {items.some((i) => i.offer_count > 1) && <p className="small muted">Cards show the lowest price across all sellers. Open a product to choose this seller&apos;s offer.</p>}</div>
  );
}
