import type { Metadata } from "next";
import { readCompare } from "@/actions/preferences";
import Image from "next/image";
import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import { BookOpen, FileText, SlidersHorizontal, ListChecks } from "lucide-react";
import { asPublic, sql } from "@/server/db";
import { cards, getCategories, onOffer } from "@/server/catalogue";
import { getSettings } from "@/server/settings";
import { Grid } from "@/components/product-card";
import { External } from "@/components/ui";
import { count } from "@/lib/format";
import { KINDS } from "@/lib/resources";
import { homeLayout, type SectionKey } from "@/lib/storefront";

export const metadata: Metadata = { alternates: { canonical: "/" } };

export default async function Home() {
  const settings = await getSettings(), layout = homeLayout(settings.homeSections).filter((s) => s.shown).map((s) => s.key);
  const [categories, comparing, data] = await Promise.all([getCategories(), readCompare(), asPublic(async (db) => {
    const featured = await cards(db, sql`p.featured`, sql`c.sort, lower(p.name)`, settings.featuredCount);
    const seen = layout.includes("featured") ? featured.map((f) => f.id) : [];
    return {
      featured, offers: (await onOffer(db, 100)).filter((p) => !settings.hiddenOffers.includes(p.id)).slice(0, 20),
      arrivals: await cards(db, sql`p.approved_at > now() - interval '30 days' AND p.id <> ALL(${seen}::uuid[])`, sql`p.approved_at DESC, p.name`, 4),
      recent: await db.many<{ slug: string; name: string; mpn: string; manufacturer: string; category: string }>(sql`SELECT p.slug, p.name, p.mpn, m.name AS manufacturer, c.name AS category FROM products p JOIN manufacturers m ON m.id = p.manufacturer_id JOIN categories c ON c.id = p.category_id WHERE p.status = 'approved' AND p.kind = 'part' ORDER BY p.approved_at DESC, p.name DESC LIMIT 6`),
      makers: await db.many<{ slug: string; name: string; n: number }>(sql`SELECT m.slug, m.name, count(p.id) AS n FROM manufacturers m JOIN products p ON p.manufacturer_id = m.id AND p.status = 'approved' AND p.kind = 'part' GROUP BY m.id ORDER BY n DESC, m.name LIMIT 14`),
      docs: await db.many<{ title: string; url: string; publisher: string; kind: string }>(sql`SELECT title, url, publisher, kind FROM resources ORDER BY created_at DESC, title LIMIT 4`),
    };
  })]);
  const popular = categories.filter((c) => c.units > 0).sort((a, b) => b.units - a.units).slice(0, 4);
  // White and tinted backgrounds take turns, whatever the order.
  const parts = (tone: string): Record<SectionKey, ReactNode> => ({
    offers: data.offers.length > 0 && (<section className={tone} id="offers"><div className="wrap stack">
        <h2>Offers</h2>
        <p className="muted">Each crossed-out price is the lowest price that seller charged in the 30 days before the offer began.</p>
        <Grid items={data.offers} comparing={comparing} offers />
      </div></section>),
    trust: (<section className="trust" aria-label="What you get on every product"><div className="wrap"><ul>
        <li><BookOpen size={24} aria-hidden /><b>Manufacturer documentation</b><span>Links to the maker&apos;s own pages</span></li>
        <li><SlidersHorizontal size={24} aria-hidden /><b>Technical specifications</b><span>Each value shows its source</span></li>
        <li><FileText size={24} aria-hidden /><b>Datasheet access</b><span>Linked on product pages</span></li>
        <li><ListChecks size={24} aria-hidden /><b>Engineering-focused discovery</b><span>Filter by voltage, bus and package</span></li>
      </ul></div></section>),
    categories: (<section className={tone}><div className="wrap">
        <div className="between"><h2>Shop by category</h2><Link href="/categories">All categories</Link></div>
        <div className="cats">{categories.map((c) => (
          <Link className="cat" key={c.id} href={`/categories/${c.slug}`}>
            <div><h3>{c.name}</h3><p>{c.description}</p><p className="count">{count(c.products, "product")}</p></div>
            {c.image && <Image src={c.image} alt="" width={600} height={400} sizes="(max-width: 960px) 50vw, 340px" />}
          </Link>))}
        </div>
      </div></section>),
    featured: data.featured.length > 0 && (<section className={tone}><div className="wrap">
        <div className="between"><h2>Featured products</h2><Link href="/products">See all products</Link></div>
        <Grid items={data.featured} comparing={comparing} />
      </div></section>),
    arrivals: data.arrivals.length > 0 && (<section className={tone}><div className="wrap">
        <div className="between"><h2>New arrivals</h2><Link href="/new-arrivals">All new arrivals</Link></div>
        <Grid items={data.arrivals} comparing={comparing} />
      </div></section>),
    popular: popular.length > 0 && (<section className={tone}><div className="wrap">
        <div className="between"><h2>Popular categories</h2><p className="muted small">Ranked by units ordered</p></div>
        <div className="makers">{popular.map((c) => <Link key={c.id} href={`/categories/${c.slug}`}>{c.name}</Link>)}</div>
      </div></section>),
    tools: (<section className={tone}><div className="wrap">
        <div className="between"><h2>Engineering tools</h2></div>
        <div className="tools four">
          <div><h3>Build a computer that fits</h3><p className="muted">Choose the parts and see at once whether they work together.</p><Link href="/tools/pc-builder">Open the PC builder</Link></div>
          <div><h3>Compare parts side by side</h3><p className="muted">Put two to four parts in one table and see where they differ.</p><Link href="/compare">Compare parts</Link></div>
          <div><h3>Check if two parts connect</h3><p className="muted">Test supply voltage, logic level and shared buses using documented values.</p><Link href="/tools/compatibility">Check compatibility</Link></div>
          <div><h3>Buy a finished project</h3><p className="muted">See what our sellers have built and order one for yourself.</p><Link href="/projects">Browse projects</Link></div>
        </div>
      </div></section>),
    makers: (<section className={tone}><div className="wrap">
        <div className="between"><h2>Featured manufacturers</h2></div>
        <div className="makers">{data.makers.map((m) => <Link key={m.slug} href={`/products?manufacturer=${m.slug}`}>{m.name}</Link>)}</div>
      </div></section>),
    recent: (<section className={tone}><div className="wrap split">
        <div>
          <div className="between"><h2>Recently added components</h2></div>
          <ul className="list">{data.recent.map((r) => <li key={r.slug}><Link href={`/products/${r.slug}`}>{r.name}</Link><p className="small muted">{r.manufacturer}, {r.category}</p></li>)}</ul>
        </div>
        <div>
          <div className="between"><h2>Technical resources</h2><Link href="/resources">Browse the library</Link></div>
          <ul className="list">{data.docs.map((d) => <li key={d.url}><External href={d.url}>{d.title}</External><p className="small muted">{KINDS[d.kind]} by {d.publisher}</p></li>)}</ul>
        </div>
      </div></section>),
    sell: (<section className="sell"><div className="wrap">
        <div><h2>Sell electronic components on Ohmnest</h2><p>Attach your price and stock to a shared catalogue. Our team reviews every supplier before their offers go live.</p></div>
        <Link className="btn" href="/become-a-supplier">Become a Supplier</Link>
      </div></section>),
  });
  const sections = layout.filter((k) => parts("")[k]), striped: SectionKey[] = sections.filter((k) => k !== "trust" && k !== "sell");
  const draw = (k: SectionKey) => parts(striped.indexOf(k) % 2 ? "section" : "section tint")[k];
  return (
    <>
      <section className="hero">
        {settings.heroImage ? <Image className="photo" src={`/media/${settings.heroImage}`} alt="" width={1600} height={1067} sizes="(max-width: 680px) 100vw, 70vw" /> : <>
          <Image className="photo night" src="/parts/hero-photo.webp" alt="A hand testing a circuit board with a probe, beside a laptop and a multimeter" width={1300} height={888} sizes="(max-width: 680px) 100vw, 70vw" />
          <Image className="photo day" src="/parts/hero-photo-light.webp" alt="A circuit board on a white workbench, with a soldering iron and red wires behind it" width={1280} height={720} sizes="(max-width: 680px) 100vw, 70vw" />
        </>}
        <div className="wrap">
        <div className="copy">
          <h1>{settings.heroTitle}</h1>
          <p className="lead">{settings.heroText}</p>
          <div className="row"><Link className="btn" href="/products">Shop All Products</Link><Link className="btn plain" href="/categories">Explore Categories</Link></div>
        </div>
      </div></section>
      {sections.map((key) => <Fragment key={key}>{draw(key)}</Fragment>)}
    </>
  );
}
