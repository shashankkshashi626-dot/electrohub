import Link from "next/link";
import { startBulk, startDeal, stopBulk, stopDeal } from "@/actions/offers";
import { ActionForm, Field, Hidden, Select, Submit } from "@/components/form";
import { Table } from "@/components/ui";
import { date, inr } from "@/lib/format";
import { asActor } from "@/server/db";
import { sellerOffers } from "@/server/offers";
import { currentActor, requireSeller } from "@/server/session";

export const metadata = { title: "Offers" };
const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" });
const inDays = (n: number) => day.format(new Date(Date.now() + n * 86400_000));
export default async function Page() {
  const s = await requireSeller(), rows = await asActor(await currentActor(), (db) => sellerOffers(db, s.seller.id));
  const head = <div><h1>Offers</h1><p className="muted" style={{ marginTop: 6 }}>You decide the discount, and it comes out of your own price. Price offers show on the shop&apos;s home page. Offers on projects, and lower prices for larger quantities, show on the product&apos;s own page.</p></div>;
  if (!rows.length) return <>{head}<div className="empty"><p>Offers need a listing that is on sale.</p><Link className="btn" href="/seller/products/new">Add a product</Link></div></>;
  const deals = rows.filter((r) => r.deal !== null), bulk = rows.filter((r) => r.bulk_min !== null), free = rows.filter((r) => r.deal === null && r.ready), waiting = rows.filter((r) => !r.ready);
  return <>{head}
    <section className="panel stack"><h2>Price offer</h2>
      <p className="muted small">The offer price must be below your lowest price in the last 30 days. Customers see that lowest price crossed out. An offer runs for up to 30 days, and the listing must first be on sale for 7 days.</p>
      {free.length ? <ActionForm action={startDeal} resetOnSuccess>
        <Select name="offerId" label="Product" options={free.map((r) => ({ value: r.id, label: `${r.name}: ${inr(r.price)}${r.lowest !== null && r.lowest < r.price ? `, lowest in 30 days ${inr(r.lowest)}` : ""}` }))} />
        <div className="cols"><Field name="price" label="Offer price (₹)" inputMode="decimal" /><Field name="ends" label="Last day" type="date" min={inDays(0)} max={inDays(29)} /></div>
        <div><Submit>Start offer</Submit></div></ActionForm> : <p className="notice">No listing is ready for a price offer yet.</p>}
      {waiting.length > 0 && <details><summary>Listings that are too new for a price offer ({waiting.length})</summary><ul className="list small">{waiting.map((r) => <li key={r.id}>{r.name}: from {date(r.ready_at!)}</li>)}</ul></details>}
      <Table caption="Running price offers" head={["Product", ["Before", "num"], ["Offer price", "num"], "Last day", ""]} empty="No price offers are running." rows={deals.map((r) => ({ key: r.id, cells: [r.name, inr(r.was!), inr(r.deal!), date(r.ends!),
        <ActionForm key="x" action={stopDeal} className="inline" confirm={`End the offer on ${r.name} now?`}><Hidden offerId={r.id} /><Submit tone="link">End offer</Submit></ActionForm>] }))} />
    </section>
    <section className="panel stack"><h2>Lower price for larger quantities</h2>
      <p className="muted small">Useful for classes, clubs and workshops. The cart applies it by itself when the customer buys enough of one product.</p>
      <ActionForm action={startBulk} resetOnSuccess>
        <Select name="offerId" label="Product" options={rows.map((r) => ({ value: r.id, label: `${r.name}: ${inr(r.price)}` }))} />
        <div className="cols"><Field name="min" label="Customer buys at least" type="number" min={2} max={9999} /><Field name="price" label="Price for each one (₹)" inputMode="decimal" /></div>
        <div><Submit>Save quantity price</Submit></div></ActionForm>
      <Table caption="Prices for larger quantities" head={["Product", ["Normal price", "num"], ["From quantity", "num"], ["Price each", "num"], ""]} empty="No quantity prices are set." rows={bulk.map((r) => ({ key: r.id, cells: [r.name, inr(r.price), r.bulk_min!.toLocaleString("en-IN"), inr(r.bulk_price!),
        <ActionForm key="x" action={stopBulk} className="inline" confirm={`Remove the quantity price from ${r.name}?`}><Hidden offerId={r.id} /><Submit tone="link">Remove</Submit></ActionForm>] }))} />
    </section></>;
}
