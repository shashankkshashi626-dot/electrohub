import { notFound } from "next/navigation";
import { z } from "zod";
import { asActor } from "@/server/db";
import { sellerOrderDetails } from "@/server/orders";
import { currentActor, requireSeller } from "@/server/session";
import { sellerOrderAction, uploadInvoice } from "@/actions/seller";
import { ActionForm, Field, FileField, Hidden, Submit } from "@/components/form";
import { History, Items, SellerTotals, ShipTo, Tracking } from "@/components/order-parts";
import { TransitionForms } from "@/components/transition-form";
import { Crumbs, Pill } from "@/components/ui";
import { dateTime, inr, percent } from "@/lib/format";
import { allowedTransitions } from "@/lib/order-state";

export const metadata = { title: "Order" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, s = await requireSeller();
  if (!z.uuid().safeParse(id).success) notFound();
  const [o] = await asActor(await currentActor(), (db) => sellerOrderDetails(db, { id }));
  if (!o || o.seller_id !== s.seller.id || o.status === "awaiting_payment") notFound();
  return <><Crumbs items={[["Orders", "/seller/orders"], [o.order_number]]} /><div className="between"><h1>Order {o.order_number}</h1><Pill status={o.status} /></div><p className="muted">Received {dateTime(o.created_at)}. {o.payment_method === "cod" ? "Collect cash when you deliver." : "Paid online."}</p>
    {o.reason && <p className="notice warn"><b>Reason given:</b> {o.reason}</p>}<Items o={o} />
    <div className="split"><section className="panel"><h2>Next step</h2><TransitionForms id={o.id} from={o.status} to={allowedTransitions(o.status, "seller")} action={sellerOrderAction} /></section><section className="panel"><h2>Deliver to</h2><ShipTo a={o.ship_to} /><Tracking o={o} /></section>
      <section className="panel"><h2>Amounts</h2><SellerTotals o={o} /><p className="small muted" style={{ marginTop: 10 }}>{o.commission_paise === null ? "No commission was configured when this order was placed." : `Marketplace commission: ${inr(o.commission_paise)}${o.commission_bps !== null ? ` (${percent(o.commission_bps)} of items)` : ""}.`}</p></section><section className="panel"><h2>History</h2><History o={o} /></section></div>
    <section className="panel"><h2>Tax invoice</h2>{o.invoice && <p style={{ marginBottom: 12 }}><a href={`/api/invoices/${o.invoice.id}`}>Invoice {o.invoice.invoice_number}</a></p>}{["accepted", "processing", "shipped", "delivered"].includes(o.status) ? <ActionForm action={uploadInvoice} resetOnSuccess><Hidden id={o.id} /><div className="cols"><Field name="number" label="Invoice number" maxLength={60} /><FileField name="file" label="Invoice PDF" accept="application/pdf" hint="Create it in your billing software, then attach it here." /></div><div><Submit tone="blue" small>{o.invoice ? "Replace invoice" : "Add invoice"}</Submit></div></ActionForm> : <p className="muted">You can add an invoice after you accept the order.</p>}</section></>;
}
