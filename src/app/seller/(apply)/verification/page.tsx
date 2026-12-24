import Link from "next/link";
import { redirect } from "next/navigation";
import { asActor, sql } from "@/server/db";
import { actorFor, requireUser } from "@/server/session";
import { addDocument } from "@/actions/seller";
import { ActionForm, FileField, Submit } from "@/components/form";
import { Pill } from "@/components/ui";
import { date } from "@/lib/format";
import { siteLink } from "@/lib/sites";

export const metadata = { title: "Business verification" };
const TEXT = { pending: ["Your application is being reviewed", "An administrator checks your details and documents. You will get a notification with the decision."], approved: ["Your business is approved", "You can list products and receive orders."], rejected: ["Your application needs changes", "Fix the points below and send it again."], suspended: ["Your account is suspended", "Your listings are hidden and you cannot use the seller portal. Contact support to discuss this."] } as const;
export default async function Page() {
  const s = await requireUser();
  if (!s.seller) redirect(siteLink("/become-a-supplier"));
  const d = await asActor(actorFor(s), async (db) => ({ s: await db.one<{ status_reason: string | null; created_at: string; reviewed_at: string | null; business_name: string; gstin: string | null; address: string; city: string; state: string; pin: string; business_type: string }>(sql`SELECT * FROM sellers WHERE id = ${s.seller!.id}`), docs: await db.many<{ id: string; kind: string; file_name: string; created_at: string }>(sql`SELECT id, kind, file_name, created_at FROM seller_documents WHERE seller_id = ${s.seller!.id} ORDER BY created_at`) }));
  const [title, body] = TEXT[s.seller.status];
  return <div className="wrap page stack narrow"><h1>Business verification</h1>
    <div className={`notice ${{ pending: "", approved: "good", rejected: "warn", suspended: "bad" }[s.seller.status]}`}><h2>{title}</h2><p>{body}</p>{d.s.status_reason && <p><b>Reason:</b> {d.s.status_reason}</p>}{s.seller.status === "approved" && <Link className="btn small" href="/seller">Open seller dashboard</Link>}{s.seller.status === "rejected" && <Link className="btn small" href={siteLink("/seller/register")}>Update application</Link>}{s.seller.status === "suspended" && <Link className="btn small plain" href={siteLink("/contact?topic=selling")}>Contact support</Link>}</div>
    <section className="panel"><div className="between"><h2>{d.s.business_name}</h2><Pill status={s.seller.status} /></div><dl className="facts"><dt>Business type</dt><dd>{d.s.business_type}</dd><dt>GSTIN</dt><dd>{d.s.gstin ?? "Not provided"}</dd><dt>Address</dt><dd>{d.s.address}, {d.s.city}, {d.s.state} {d.s.pin}</dd><dt>Applied</dt><dd>{date(d.s.created_at)}</dd>{d.s.reviewed_at && <><dt>Last reviewed</dt><dd>{date(d.s.reviewed_at)}</dd></>}</dl></section>
    {s.seller.status !== "suspended" && <section className="panel"><h2>Documents</h2><ul className="list">{d.docs.map((x) => <li key={x.id}><a href={`/api/documents/${x.id}`}>{x.file_name}</a><p className="small muted">{x.kind}, added {date(x.created_at)}</p></li>)}</ul><div style={{ marginTop: 16 }}><ActionForm action={addDocument} resetOnSuccess><FileField name="file" label="Add another document" accept=".pdf,.png,.jpg,.jpeg" hint="PDF, PNG or JPG, up to 4 MB." /><div><Submit small tone="blue">Add document</Submit></div></ActionForm></div></section>}
  </div>;
}
