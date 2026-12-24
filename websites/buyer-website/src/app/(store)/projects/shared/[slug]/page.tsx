import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { asPublic } from "@/server/db";
import { getProduct } from "@/server/catalogue";
import { approvedProject, sharedParts } from "@/server/shared-projects";
import { addItem } from "@/actions/shop";
import { ActionForm, Field, Hidden, Submit } from "@/components/form";
import { Price, Terms } from "@/components/price";
import { Crumbs, Table } from "@/components/ui";
import { date, inr } from "@/lib/format";

type P = { params: Promise<{ slug: string }> };
const load = cache((slug: string) => asPublic(async (db) => { const s = await approvedProject(db, slug); return s && { ...s, list: await sharedParts(db, s.id) }; }));
export async function generateMetadata({ params }: P): Promise<Metadata> {
  const s = await load((await params).slug);
  return s ? { title: s.title, description: s.summary, alternates: { canonical: `/projects/shared/${s.slug}` }, openGraph: { title: s.title, description: s.summary, images: [`/media/${s.image_key}`] } } : {};
}
export default async function Page({ params }: P) {
  const { slug } = await params, [s, item] = await Promise.all([load(slug), getProduct(slug)]);
  if (!s) notFound();
  const o = item?.offers[0], reviews = item?.reviews ?? [];
  return (
    <div className="wrap page stack">
      <Crumbs items={[["Projects", "/projects"], [s.title]]} />
      <div className="product">
        <div className="build-photo"><Image src={`/media/${s.image_key}`} alt={s.title} width={1200} height={900} sizes="(max-width: 960px) 100vw, 620px" preload /></div>
        <div className="stack">
          <div className="stack" style={{ gap: 10 }}><h1>{s.title}</h1><p className="lead">{s.summary}</p><p className="muted">By {s.maker_name}</p></div>
          <div className="panel stack" style={{ gap: 12 }}>
            {o ? <><div className="stack" style={{ gap: 4 }}><Price price={o.price} was={o.was} /><Terms o={o} />
                <p>Sold by <Link href={`/sellers/${o.seller_slug}`}>{o.seller}</Link>, {o.city}</p>
                <p className={`stock${o.available > 0 ? "" : " out"}`}>{o.available > 0 ? `${o.available.toLocaleString("en-IN")} in stock` : "Out of stock"}</p>
                <ul className="small muted">{o.methods.map((m) => <li key={m.name}>{m.name}: {m.fee ? inr(m.fee) : "free"}{m.freeOver && m.fee ? `, free over ${inr(m.freeOver)}` : ""}{m.note ? `. ${m.note}` : ""}</li>)}</ul>
                {o.note && <p className="small">Seller note: {o.note}</p>}</div>
              {o.available > 0 && <ActionForm action={addItem} className="to-cart"><Hidden offerId={o.id} /><div className="qty"><Field name="quantity" label="Quantity" type="number" min={1} max={o.available} defaultValue={1} /></div><Submit>Add to cart</Submit></ActionForm>}</>
              : <p className="muted">This project cannot be ordered right now.</p>}
          </div>
        </div>
      </div>
      <section className="stack" style={{ gap: 12, marginTop: 20 }}><h2>How it works</h2><p className="written">{s.description}</p></section>
      <section className="stack" style={{ gap: 12, marginTop: 20 }}><h2>What&apos;s inside</h2>
        <Table caption={`Parts used in ${s.title}`} head={["Part", ["Quantity", "num"]]} empty="No parts are listed." rows={s.list.map((i) => ({ key: i.product_id, cells: [
          <span key="n">{i.listed ? <Link href={`/products/${i.slug}`}>{i.name}</Link> : i.name}<p className="small muted">{i.manufacturer} {i.mpn}</p></span>, i.quantity] }))} />
        <p className="hint">These parts are included in the project. The seller who made it wrote this page.</p></section>
      {reviews.length > 0 && <section className="stack" style={{ gap: 12, marginTop: 20 }}><h2>Reviews from verified buyers</h2><ul className="list">{reviews.map((r, i) => <li key={i}><b>{r.rating} out of 5</b><p>{r.body}</p><p className="small muted">{r.author_name}, {date(r.created_at)}</p></li>)}</ul></section>}
    </div>
  );
}
