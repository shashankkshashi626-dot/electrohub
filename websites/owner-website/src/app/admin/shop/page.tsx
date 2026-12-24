import Link from "next/link";
import { adminDb } from "@/server/admin-db";
import { onOffer } from "@/server/catalogue";
import { asPublic, sql } from "@/server/db";
import { readSettings } from "@/server/settings";
import { toggleFeatured } from "@/actions/admin";
import { addFeatured, moveSection, removeBannerPhoto, saveBanner, saveFeaturedCount, saveMenu, saveOrdering, toggleHomeOffer } from "@/actions/storefront";
import { ActionForm, Area, Check, Field, FileField, Hidden, Select, Submit } from "@/components/form";
import { Price } from "@/components/price";
import { siteLink } from "@/lib/sites";
import { homeLayout, MENU, SECTIONS } from "@/lib/storefront";

export const metadata = { title: "Shop website" };
export default async function Page() {
  const [d, offers] = await Promise.all([adminDb(async (db) => ({
    s: await readSettings(db),
    products: await db.many<{ id: string; name: string; featured: boolean }>(sql`SELECT p.id, p.name, p.featured FROM products p JOIN categories c ON c.id = p.category_id WHERE p.status = 'approved' AND p.kind = 'part' AND c.active ORDER BY c.sort, lower(p.name)`),
  })), asPublic((db) => onOffer(db, 100))]);
  const { s } = d, sections = homeLayout(s.homeSections), featured = d.products.filter((p) => p.featured);
  const rest = d.products.filter((p) => !p.featured).map((p) => ({ value: p.id, label: p.name })).sort((a, b) => a.label.localeCompare(b.label));
  return <><div className="between"><div><h1>Shop website</h1><p className="muted" style={{ marginTop: 6 }}>Changes show in the shop as soon as you save them.</p></div><Link className="btn plain" href={siteLink("/")}>View shop</Link></div>
    <section className="panel"><h2>Orders</h2><ActionForm action={saveOrdering}>
      <Check name="open" label="Take new orders" defaultChecked={s.ordersOpen} />
      <Field name="message" label="Message while orders are paused" maxLength={200} defaultValue={s.closedMessage} hint="While paused, customers can look around and fill their cart, but not order. Orders already placed continue." />
      <div><Submit>Save orders setting</Submit></div></ActionForm></section>

    <section className="panel stack"><h2>Top banner</h2><ActionForm action={saveBanner}>
      <Field name="title" label="Heading" maxLength={70} defaultValue={s.heroTitle} /><Area name="lead" label="Text" rows={3} defaultValue={s.heroText} />
      <FileField name="photo" label={s.heroImage ? "Replace your photo" : "Use your own photo"} accept="image/jpeg,image/png,image/webp" required={false} hint="JPG, PNG or WebP. Large photos are made smaller for you. A wide photo with its subject on the right works best. Use a photo you own or have permission to use." />
      <div><Submit>Save banner</Submit></div></ActionForm>
      {s.heroImage && <ActionForm action={removeBannerPhoto} className="inline" confirm="Delete your photo and use the original one?"><Submit tone="link">Go back to the original photo</Submit></ActionForm>}</section>

    <section className="panel"><h2>Home page sections</h2><p className="muted small" style={{ marginBottom: 12 }}>The first one is shown at the top, under the banner.</p>
      <ol className="list">{sections.map(({ key, shown }, i) => { const [name, note] = SECTIONS[key]; return <li key={key} className="between"><div><b>{name}</b>{!shown && <> <span className="pill warn">Hidden</span></>}{note && <p className="small muted">{note}</p>}</div>
        <div className="row">{([["up", "Move up", i > 0], ["down", "Move down", i < sections.length - 1], [shown ? "hide" : "show", shown ? "Hide" : "Show", true]] as const).map(([to, label, on]) => on && <ActionForm key={to} action={moveSection} className="inline"><input type="hidden" name="key" value={key} /><Hidden to={to} /><Submit tone="link">{label}<span className="sr"> {name}</span></Submit></ActionForm>)}</div></li>; })}</ol></section>

    <section className="panel"><h2>Offers on the home page</h2><p className="muted small" style={{ marginBottom: 12 }}>Sellers set the prices. Hiding an offer takes it off the home page; buyers still pay the offer price.</p>
      {offers.length ? <ul className="list">{offers.map((p) => { const hidden = s.hiddenOffers.includes(p.id); return <li key={p.id} className="between"><div><Link href={siteLink(`/products/${p.slug}`)}>{p.name}</Link>{hidden && <> <span className="pill warn">Hidden</span></>}{p.best && <Price price={p.best.price} was={p.best.was} />}</div>
        <ActionForm action={toggleHomeOffer} className="inline"><Hidden id={p.id} show={String(hidden)} /><Submit tone="link">{hidden ? "Show" : "Hide"}<span className="sr"> {p.name}</span></Submit></ActionForm></li>; })}</ul> : <p>No seller is running an offer now.</p>}</section>

    <section className="panel stack"><h2>Featured products</h2>
      <ActionForm action={saveFeaturedCount}><div className="cols"><Field name="count" label="How many to show" type="number" min={1} max={20} defaultValue={s.featuredCount} hint="Taken from the top of the list below." /></div><div><Submit small tone="blue">Save number</Submit></div></ActionForm>
      {featured.length ? <ol className="list">{featured.map((p, i) => <li key={p.id} className="between"><div>{p.name}{i >= s.featuredCount && <p className="small muted">Not on the home page: only the first {s.featuredCount} are shown.</p>}</div><ActionForm action={toggleFeatured} className="inline"><Hidden id={p.id} /><Submit tone="link">Remove<span className="sr"> {p.name}</span></Submit></ActionForm></li>)}</ol> : <p>No products are featured, so this section is left out.</p>}
      <ActionForm action={addFeatured} resetOnSuccess><Select name="id" label="Add a product" options={rest} /><div><Submit small tone="blue">Add product</Submit></div></ActionForm></section>

    <section className="panel"><h2>Top line and menu</h2><ActionForm action={saveMenu}>
      <Field name="announcement" label="Text in the top line" maxLength={120} required={false} defaultValue={s.announcement} hint="Shown on computers and tablets. Only state services and policies you really offer." />
      <fieldset className="group"><legend>Links in the menu</legend><div className="checks">{MENU.filter(([href]) => href !== "/").map(([href, label]) => <Check key={href} name="link" value={href} label={label} defaultChecked={!s.hiddenLinks.includes(href)} />)}</div></fieldset>
      <p className="hint">A link you switch off leaves the menu. Its page still works for anyone who has the address.</p>
      <div><Submit>Save menu</Submit></div></ActionForm></section>

    <section className="panel"><h2>Other parts of the shop</h2><ul className="list">
      <li><Link href="/admin/products">Products</Link><p className="small muted">Add, change or remove a product.</p></li>
      <li><Link href="/admin/categories">Categories</Link><p className="small muted">Names, order, and which ones are shown.</p></li>
      <li><Link href="/admin/content">Pages and reviews</Link><p className="small muted">About, privacy, terms, shipping and returns, and customer reviews.</p></li>
      <li><Link href="/admin/settings">Contact details, payment and returns</Link><p className="small muted">Support email and phone, cash on delivery, tax and the return window.</p></li>
    </ul></section></>;
}
