import { notFound } from "next/navigation";
import { z } from "zod";
import { adminDb } from "@/server/admin-db";
import { sql } from "@/server/db";
import { sellerFigures } from "@/server/sellers";
import { sellerDecision } from "@/actions/admin";
import { ActionForm, Area, Hidden, Submit } from "@/components/form";
import { Crumbs, External, Pill, Stats } from "@/components/ui";
import { date, inr } from "@/lib/format";

export const metadata = { title: "Seller" };
type S = { id: string; business_name: string; contact_person: string; email: string; phone: string; address: string; city: string; state: string; pin: string; gstin: string | null; business_type: string; website: string | null; status: string; status_reason: string | null; created_at: string; account: string };
const Decide = ({ id, to, label, reason }: { id: string; to: string; label: string; reason?: boolean }) => <ActionForm action={sellerDecision}><Hidden id={id} to={to} />{reason && <Area name="reason" label="Reason" rows={3} hint="The seller will see this." />}<div><Submit tone={reason ? "danger" : "primary"}>{label}</Submit></div></ActionForm>;
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const d = await adminDb(async (db) => { const s = await db.maybe<S>(sql`SELECT s.*, u.email AS account FROM sellers s JOIN users u ON u.id = s.user_id WHERE s.id = ${id}`); return s && { s, f: await sellerFigures(db, id), cats: await db.many<{ name: string }>(sql`SELECT c.name FROM seller_categories x JOIN categories c ON c.id = x.category_id WHERE x.seller_id = ${id} ORDER BY c.sort`), docs: await db.many<{ id: string; kind: string; file_name: string; size_bytes: number; created_at: string }>(sql`SELECT * FROM seller_documents WHERE seller_id = ${id} ORDER BY created_at`) }; });
  if (!d) notFound();
  const { s } = d;
  return <><Crumbs items={[["Sellers", "/admin/sellers"], [s.business_name]]} /><div className="between"><h1>{s.business_name}</h1><Pill status={s.status} /></div>{s.status_reason && <p className="notice warn"><b>Reason on record:</b> {s.status_reason}</p>}
    <div className="split"><section className="panel"><h2>Business details</h2><dl className="facts"><dt>Type</dt><dd>{s.business_type}</dd><dt>GSTIN</dt><dd>{s.gstin ? <>{s.gstin}<p className="small muted">The format is valid. Confirm registration on the <External href="https://services.gst.gov.in/services/searchtp">GST portal</External>.</p></> : "Not provided"}</dd><dt>Contact</dt><dd>{s.contact_person}<br />{s.email}<br />{s.phone}</dd><dt>Address</dt><dd>{s.address}, {s.city}, {s.state} {s.pin}</dd><dt>Website</dt><dd>{s.website ? <External href={s.website}>{s.website}</External> : "Not provided"}</dd><dt>Categories</dt><dd>{d.cats.map((c) => c.name).join(", ")}</dd><dt>Account</dt><dd>{s.account}</dd><dt>Applied</dt><dd>{date(s.created_at)}</dd></dl></section>
      <div className="stack"><section className="panel"><h2>Documents</h2><ul className="list">{d.docs.map((x) => <li key={x.id}><a href={`/api/documents/${x.id}`}>{x.file_name}</a><p className="small muted">{x.kind}, {Math.ceil(x.size_bytes / 1024)} KB, {date(x.created_at)}</p></li>)}</ul></section>
        <section className="panel stack"><h2>Decision</h2>{s.status === "pending" && <><Decide id={id} to="approved" label="Approve seller" /><Decide id={id} to="rejected" label="Reject application" reason /></>}{s.status === "approved" && <Decide id={id} to="suspended" label="Suspend seller" reason />}{s.status === "suspended" && <Decide id={id} to="approved" label="Restore seller" />}{s.status === "rejected" && <p className="muted">The seller can correct the application and send it again.</p>}</section></div></div>
    <Stats items={[{ label: "Active listings", value: d.f.active }, { label: "Orders", value: d.f.orders }, { label: "Delivered sales", value: inr(d.f.revenue) }, { label: "Commission", value: inr(d.f.commission) }, { label: "Payout due", value: inr(d.f.payable) }]} /></>;
}
