import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { asActor, asPublic, sql } from "@/server/db";
import { cards, getProduct } from "@/server/catalogue";
import { currentActor, getSession } from "@/server/session";
import { env } from "@/server/env";
import { addItem, toggleWish } from "@/actions/shop";
import { readCompare, toggleCompare } from "@/actions/preferences";
import { ActionForm, Field, Hidden, Submit } from "@/components/form";
import { Gallery } from "@/components/gallery";
import { Price, Terms } from "@/components/price";
import { Grid } from "@/components/product-card";
import { SourceTag, SpecTable } from "@/components/spec-table";
import { Crumbs, External } from "@/components/ui";
import { date, inr } from "@/lib/format";
import { KINDS, SECTIONS } from "@/lib/resources";

type P = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: P): Promise<Metadata> {
  const p = await getProduct((await params).slug);
  if (!p || p.status !== "approved" || p.kind === "project") return {};
  const photo = p.images.find((i) => i.kind === "photo");
  return { title: `${p.name} (${p.mpn})`, description: p.short_description, alternates: { canonical: `/products/${p.slug}` }, openGraph: { title: p.name, description: p.short_description, url: `/products/${p.slug}`, images: photo ? [photo.url] : undefined } };
}
export default async function Page({ params }: P) {
  const p = await getProduct((await params).slug);
  if (!p || p.status !== "approved") notFound();
  // Carts and orders link here for everything they hold. A project has its own page, under the same slug.
  if (p.kind === "project") redirect(`/projects/shared/${p.slug}`);
  const session = await getSession(), actor = await currentActor(), nonce = (await headers()).get("x-nonce") ?? undefined;
  const [mine, comparing, related] = await Promise.all([
    session ? asActor(actor, async (db) => ({
      wished: !!(await db.maybe(sql`SELECT 1 FROM wishlist_items i JOIN wishlists w ON w.id = i.wishlist_id WHERE w.user_id = ${session.user.id} AND i.product_id = ${p.id}`)),
    })) : { wished: false },
    readCompare(),
    asPublic((db) => cards(db, sql`p.id <> ${p.id} AND (c.slug = ${p.category_slug} OR m.slug = ${p.manufacturer_slug})`, sql`(c.slug = ${p.category_slug}) DESC, p.name`, 5)),
  ]);
  const sections = SECTIONS.map(([key, label]) => ({ key, label, rows: p.specs.filter((s) => s.section === key) })).filter((s) => s.rows.length);
  const datasheet = p.documents.find((d) => d.kind === "datasheet");
  const sources = [...new Map(p.specs.filter((s) => s.source_url).map((s) => [s.source_url, s])).values()];
  const live = p.offers.filter((o) => o.available > 0), rating = p.reviews.length ? p.reviews.reduce((a, r) => a + r.rating, 0) / p.reviews.length : null;
  // Structured data only when there is a real offer to describe.
  const jsonLd = live.length ? {
    "@context": "https://schema.org", "@type": "Product", name: p.name, mpn: p.mpn, description: p.short_description, brand: { "@type": "Brand", name: p.manufacturer }, url: `${env.appUrl}/products/${p.slug}`,
    image: p.images.filter((i) => i.kind === "photo").map((i) => env.appUrl + i.url),
    offers: { "@type": "AggregateOffer", priceCurrency: "INR", lowPrice: Math.min(...live.map((o) => o.price)) / 100, highPrice: Math.max(...live.map((o) => o.price)) / 100, offerCount: live.length, availability: "https://schema.org/InStock" },
  } : null;
  return (
    <div className="wrap page">
      {jsonLd && <script type="application/ld+json" nonce={nonce} dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />}
      <Crumbs items={[["Home", "/"], [p.category, `/categories/${p.category_slug}`], [p.mpn]]} />
      <div className="product">
        <Gallery images={p.images} />
        <div className="stack">
          <div className="stack" style={{ gap: 10 }}>
            <h1>{p.name}</h1>
            <p className="lead">{p.short_description}</p>
            <dl className="facts">
              <dt>Manufacturer</dt><dd><Link href={`/products?manufacturer=${p.manufacturer_slug}`}>{p.manufacturer}</Link></dd>
              <dt>Model number</dt><dd>{p.mpn}</dd>
              <dt>Category</dt><dd><Link href={`/categories/${p.category_slug}`}>{p.category}</Link></dd>
              {rating !== null && <><dt>Rating</dt><dd><a href="#reviews">{rating.toFixed(1)} out of 5 from {p.reviews.length} verified {p.reviews.length === 1 ? "buyer" : "buyers"}</a></dd></>}
            </dl>
          </div>
          <div className="row">
            {datasheet && <a className="btn blue" href={datasheet.url} target="_blank" rel="noopener noreferrer">Open datasheet</a>}
            <ActionForm action={toggleWish} className="inline" quiet><Hidden productId={p.id} /><Submit tone="plain">{mine.wished ? "Remove from wishlist" : "Save to wishlist"}</Submit></ActionForm>
            <ActionForm action={toggleCompare} className="inline" quiet><Hidden productId={p.id} /><Submit tone="plain">{comparing.includes(p.id) ? "Remove from compare" : "Compare"}</Submit></ActionForm>
          </div>
          <p className="hint">Save it to your wishlist and we will notify you in your account when a seller lowers the price or restocks it.</p>
          <section aria-labelledby="offers" className="stack" style={{ gap: 12 }}>
            <h2 id="offers">Seller offers</h2>
            {p.offers.length ? <ul className="offers">{p.offers.map((o) => (
              <li className="offer" key={o.id}>
                <div className="stack" style={{ gap: 4 }}>
                  <Price price={o.price} was={o.was} /><Terms o={o} />
                  <p>Sold by <Link href={`/sellers/${o.seller_slug}`}>{o.seller}</Link>, {o.city}</p>
                  <p className={`stock${o.available > 0 ? "" : " out"}`}>{o.available > 0 ? `${o.available.toLocaleString("en-IN")} in stock` : "Out of stock"}</p>
                  <ul className="small muted">{o.methods.map((m) => <li key={m.name}>{m.name}: {m.fee ? inr(m.fee) : "free"}{m.freeOver && m.fee ? `, free over ${inr(m.freeOver)}` : ""}{m.note ? `. ${m.note}` : ""}</li>)}</ul>
                  {o.was ? <p className="small muted">{inr(o.was)} was the lowest price in the 30 days before this offer.</p> : o.lowest !== null && <p className="small muted">Lowest price in the last 30 days: {inr(o.lowest)}</p>}
                  {o.note && <p className="small">Seller note: {o.note}</p>}
                </div>
                {o.available > 0 && <ActionForm action={addItem} className="to-cart"><Hidden offerId={o.id} /><div className="qty"><Field name="quantity" label="Quantity" type="number" min={1} max={o.available} defaultValue={1} /></div><Submit>Add to cart</Submit></ActionForm>}
              </li>))}</ul>
              : <div className="notice"><p><b>No seller offers this part yet.</b></p><p>You can still save it or compare it. Do you stock it? <Link href="/become-a-supplier">Become a supplier</Link>.</p></div>}
          </section>
        </div>
      </div>

      <nav className="toc" aria-label="On this page">
        <a href="#description">Description</a>{sections.map((s) => <a key={s.key} href={`#${s.key}`}>{s.label}</a>)}<a href="#documentation">Documentation</a><a href="#sources">Manufacturer Sources</a>
      </nav>
      <div className="spec-sections">
        <section id="description"><h2>Description</h2><div className="prose">{p.description.split(/\n{2,}/).map((t, i) => <p key={i}>{t}</p>)}</div>{p.created_by_seller && <p className="hint" style={{ marginTop: 10 }}>This description was provided by a seller and reviewed by Ohmnest.</p>}</section>
        {sections.map((s) => <section id={s.key} key={s.key}><h2>{s.label}</h2><SpecTable rows={s.rows} caption={`${s.label} of ${p.mpn}`} /></section>)}
        <section id="documentation"><h2>Documentation</h2>{p.documents.length ? <ul className="list">{p.documents.map((d) => <li key={d.url}><External href={d.url}>{d.title}</External><p className="small muted">{KINDS[d.kind]} by {d.publisher}</p></li>)}</ul> : <p className="muted">No documents are linked yet.</p>}</section>
        <section id="sources"><h2>Manufacturer Sources</h2>
          <p className="muted" style={{ marginBottom: 10 }}>{sources.length ? "These are the pages the specifications were read from. Values not found in them are left out." : "No source pages are linked for this product. Check the manufacturer's datasheet before you design with it."}</p>
          <ul className="list">
            {p.manufacturer_url && <li><External href={p.manufacturer_url}>{p.manufacturer} product information</External></li>}
            {p.manufacturer_site && <li><External href={p.manufacturer_site}>{p.manufacturer} website</External></li>}
            {sources.map((s) => <li key={s.source_url}><SourceTag s={s} /><p className="small muted" style={{ overflowWrap: "anywhere" }}>{s.source_url}</p></li>)}
          </ul></section>
        {p.reviews.length > 0 && <section id="reviews"><h2>Reviews from verified buyers</h2><ul className="list">{p.reviews.map((r, i) => <li key={i}><b>{r.rating} out of 5</b><p>{r.body}</p><p className="small muted">{r.author_name}, {date(r.created_at)}</p></li>)}</ul></section>}
        {related.length > 0 && <section><h2>Related products</h2><Grid items={related} comparing={comparing} /></section>}
      </div>
    </div>
  );
}
