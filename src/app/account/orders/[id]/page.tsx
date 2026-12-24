import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { asActor, sql } from "@/server/db";
import { sellerOrderDetails } from "@/server/orders";
import { currentActor, requireUser } from "@/server/session";
import { customerOrderAction, submitReview } from "@/actions/shop";
import { ActionForm, Area, Field, Hidden, Select, Submit } from "@/components/form";
import { History, Items, SellerTotals, ShipTo, Tracking } from "@/components/order-parts";
import { Totals } from "@/components/totals";
import { Crumbs, Pill } from "@/components/ui";
import type { AddressInput } from "@/lib/schemas";
import { dateTime, inr } from "@/lib/format";
import { allowedTransitions } from "@/lib/order-state";

export const metadata = { title: "Order details" };
type O = { id: string; number: string; status: string; payment_method: string; contact_name: string; contact_email: string; contact_phone: string; ship_to: AddressInput; subtotal_paise: number; shipping_paise: number; tax_paise: number; tax_mode: "off" | "inclusive" | "exclusive"; total_paise: number; created_at: string; payable: boolean };
export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ placed?: string }> }) {
  const { id } = await params, { user } = await requireUser();
  if (!z.uuid().safeParse(id).success) notFound();
  const d = await asActor(await currentActor(), async (db) => {
    const o = await db.maybe<O>(sql`SELECT *, status = 'pending_payment' AND payment_due_at > now() AS payable FROM orders WHERE id = ${id} AND customer_id = ${user.id}`);
    return o && { o, parts: await sellerOrderDetails(db, { orderId: id }), pay: await db.maybe<{ status: string; test_mode: boolean }>(sql`SELECT status, test_mode FROM payments WHERE order_id = ${id} ORDER BY created_at DESC LIMIT 1`), refunds: await db.many<{ id: string; amount_paise: number; status: string; reason: string }>(sql`SELECT id, amount_paise, status, reason FROM refunds WHERE order_id = ${id} ORDER BY created_at`) };
  });
  if (!d) notFound();
  const { o, parts, pay, refunds } = d;
  return <><Crumbs items={[["My orders", "/account/orders"], [o.number]]} />
    {(await searchParams).placed && o.status === "placed" && <div className="notice good" role="status"><h2>Order placed</h2><p>Thank you. {parts.length > 1 ? "Each seller ships their items separately." : `${parts[0].seller} will confirm it next.`} Updates appear on this page.</p></div>}
    <div className="between"><h1>Order {o.number}</h1><Pill status={o.status} /></div><p className="muted">Placed {dateTime(o.created_at)}</p>
    {o.payable && <div className="notice warn"><p>This order is not paid yet. Your items are held for a short time.</p><Link className="btn small" href={`/checkout/pay/${o.id}`}>Pay now</Link></div>}
    <div className="split"><section className="panel"><h2>Delivery address</h2><ShipTo a={o.ship_to} /></section>
      <section className="panel"><h2>Payment</h2><p style={{ marginBottom: 12 }}>{o.payment_method === "cod" ? "Cash on delivery" : "Paid online with Razorpay"} {pay && <Pill status={pay.status} />} {pay?.test_mode && <span className="pill warn">Test payment</span>}</p><Totals q={{ subtotal: o.subtotal_paise, shipping: o.shipping_paise, tax: o.tax_paise, total: o.total_paise, taxMode: o.tax_mode }} /></section></div>
    {refunds.length > 0 && <section className="panel"><h2>Refunds</h2><ul className="list">{refunds.map((r) => <li key={r.id} className="between"><span>{r.reason}</span><span><b>{inr(r.amount_paise)}</b> <Pill status={r.status} /></span></li>)}</ul></section>}
    {parts.map((p) => { const next = allowedTransitions(p.status, "customer"); return (
      <section className="panel stack" key={p.id}><div className="between"><h2>Sold by <Link href={`/sellers/${p.seller_slug}`}>{p.seller}</Link></h2><Pill status={p.status} /></div>
        <Tracking o={p} />{p.invoice && <p><a href={`/api/invoices/${p.invoice.id}`}>Download invoice {p.invoice.invoice_number}</a></p>}<Items o={p} />
        <div className="split"><div><h3 style={{ marginBottom: 10 }}>Progress</h3><History o={p} /></div><SellerTotals o={p} /></div>
        {next.includes("cancelled") && <ActionForm action={customerOrderAction} className="inline" confirm="Cancel these items?"><Hidden id={p.id} to="cancelled" /><Submit tone="danger" small>Cancel these items</Submit></ActionForm>}
        {next.includes("return_requested") && <details><summary>Request a return</summary><ActionForm action={customerOrderAction}><Hidden id={p.id} to="return_requested" /><Field name="reason" label="Reason for the return" maxLength={500} hint="The seller reviews every request." /><div><Submit tone="blue" small>Send return request</Submit></div></ActionForm></details>}
        {["delivered", "return_requested", "returned"].includes(p.status) && p.items.filter((i) => !i.reviewed).map((i) => <details key={i.id}><summary>Review {i.product_name}</summary><ActionForm action={submitReview}><Hidden itemId={i.id} /><Select name="rating" label="Rating" options={["5", "4", "3", "2", "1"].map((v) => ({ value: v, label: `${v} out of 5` }))} /><Area name="body" label="Your review" rows={3} hint="Your first name is shown with the review." /><div><Submit tone="blue" small>Publish review</Submit></div></ActionForm></details>)}
      </section>); })}</>;
}
