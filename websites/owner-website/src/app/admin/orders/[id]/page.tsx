import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { adminDb } from "@/server/admin-db";
import { sql } from "@/server/db";
import { sellerOrderDetails } from "@/server/orders";
import { adminOrderAction } from "@/actions/admin";
import { History, Items, SellerTotals, ShipTo, Tracking } from "@/components/order-parts";
import { TransitionForms } from "@/components/transition-form";
import { Crumbs, Pill } from "@/components/ui";
import type { AddressInput } from "@/lib/schemas";
import { dateTime, inr } from "@/lib/format";
import { allowedTransitions } from "@/lib/order-state";

export const metadata = { title: "Order" };
type O = { number: string; status: string; contact_name: string; contact_email: string; contact_phone: string; ship_to: AddressInput; total_paise: number; created_at: string; payment_method: string };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const d = await adminDb(async (db) => { const o = await db.maybe<O>(sql`SELECT * FROM orders WHERE id = ${id}`); return o && { o, parts: await sellerOrderDetails(db, { orderId: id }) }; });
  if (!d) notFound();
  const { o, parts } = d;
  return <><Crumbs items={[["Orders", "/admin/orders"], [o.number]]} /><div className="between"><h1>Order {o.number}</h1><Pill status={o.status} /></div><p className="muted">Placed {dateTime(o.created_at)}, {inr(o.total_paise)}, {o.payment_method === "cod" ? "cash on delivery" : "paid online"}. <Link href="/admin/payments">Payments</Link></p>
    <div className="split"><section className="panel"><h2>Customer</h2><p>{o.contact_name}<br />{o.contact_email}<br />{o.contact_phone}</p></section><section className="panel"><h2>Deliver to</h2><ShipTo a={o.ship_to} /></section></div>
    {parts.map((p) => <section className="panel stack" key={p.id}><div className="between"><h2><Link href={`/admin/sellers/${p.seller_id}`}>{p.seller}</Link></h2><Pill status={p.status} /></div>{p.reason && <p><b>Reason given:</b> {p.reason}</p>}<Tracking o={p} />{p.invoice && <p><a href={`/api/invoices/${p.invoice.id}`}>Invoice {p.invoice.invoice_number}</a></p>}<Items o={p} /><div className="split"><div><h3 style={{ marginBottom: 10 }}>History</h3><History o={p} /></div><SellerTotals o={p} /></div>
      <details><summary>Step in for the seller</summary><div style={{ marginTop: 14 }}><TransitionForms id={p.id} from={p.status} to={allowedTransitions(p.status, "admin")} action={adminOrderAction} /></div></details></section>)}</>;
}
