import Link from "next/link";
import { adminDb } from "@/server/admin-db";
import { sql } from "@/server/db";
import { refundDecision } from "@/actions/admin";
import { ActionForm, Field, Hidden, Submit } from "@/components/form";
import { Empty, Pill } from "@/components/ui";
import { dateTime, inr } from "@/lib/format";

export const metadata = { title: "Refunds" };
export default async function Page() {
  const rows = await adminDb((db) => db.many<{ id: string; order_id: string; number: string; amount_paise: number; reason: string; status: string; reference: string | null; provider: string; seller: string | null; created_at: string }>(sql`SELECT f.*, o.number, p.provider, s.business_name AS seller FROM refunds f JOIN orders o ON o.id = f.order_id JOIN payments p ON p.id = f.payment_id LEFT JOIN seller_orders so ON so.id = f.seller_order_id LEFT JOIN sellers s ON s.id = so.seller_id ORDER BY (f.status IN ('requested','failed')) DESC, f.created_at DESC LIMIT 200`));
  return <><div><h1>Refunds</h1><p className="muted" style={{ marginTop: 6 }}>A refund request opens when a paid item is cancelled or its return is accepted.</p></div>{!rows.length ? <Empty title="No refunds"><p>Requests will appear here.</p></Empty> : <ul className="panel list">{rows.map((r) => <li key={r.id} className="stack" style={{ gap: 10 }}><div className="between"><div><Link href={`/admin/orders/${r.order_id}`}>{r.number}</Link> <Pill status={r.status} /><p>{r.reason}</p><p className="small muted">{r.seller && `${r.seller}, `}{dateTime(r.created_at)}{r.reference && `. ${r.reference}`}</p></div><b>{inr(r.amount_paise)}</b></div>
    {["requested", "failed"].includes(r.status) && <div className="split"><ActionForm action={refundDecision} confirm={r.provider === "razorpay" ? `Send ${inr(r.amount_paise)} back to the customer through Razorpay?` : undefined}><Hidden id={r.id} to="process" />{r.provider === "cod" && <Field name="reference" label="Bank transfer reference" hint="Pay the customer first, then record it." />}<div><Submit small>{r.provider === "cod" ? "Record refund" : r.status === "failed" ? "Try refund again" : "Send refund"}</Submit></div></ActionForm>{r.status === "requested" && <ActionForm action={refundDecision}><Hidden id={r.id} to="reject" /><Field name="reason" label="Reason for rejecting" /><div><Submit small tone="danger">Reject refund</Submit></div></ActionForm>}</div>}</li>)}</ul>}</>;
}
