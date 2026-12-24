import Image from "next/image";
import Link from "next/link";
import { adminDb } from "@/server/admin-db";
import { projectsByStatus, sharedPartsOf } from "@/server/shared-projects";
import { projectDecision } from "@/actions/admin";
import { ActionForm, Field, Hidden, Submit } from "@/components/form";
import { Pill, Tabs } from "@/components/ui";
import { dateTime, inr } from "@/lib/format";
import { siteLink } from "@/lib/sites";

export const metadata = { title: "Projects" };
const EMPTY: Record<string, string> = { pending: "No projects are waiting for approval.", approved: "No projects are live yet.", rejected: "No projects have been rejected.", removed: "No projects have been taken down." };
export default async function Page({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const asked = (await searchParams).status ?? "", status = asked in EMPTY ? asked : "pending";
  const d = await adminDb(async (db) => { const items = await projectsByStatus(db, status); return { items, parts: await sharedPartsOf(db, items.map((s) => s.id)) }; });
  return <><div><h1>Projects</h1><p className="muted" style={{ marginTop: 6 }}>Projects that sellers want to sell on the shop&apos;s Projects page. Customers cannot see or buy one until you approve it.</p></div>
    <Tabs base="/admin/projects" current={status === "pending" ? "" : status} items={[["", "Waiting for approval"], ["approved", "Live"], ["rejected", "Rejected"], ["removed", "Taken down"]]} />
    {!d.items.length && <div className="empty"><p>{EMPTY[status]}</p></div>}
    {d.items.map((s) => <section className="panel review" key={s.id}>
      <Image src={`/media/${s.image_key}`} alt={`Photo sent with ${s.title}`} width={720} height={540} sizes="(max-width: 960px) 100vw, 320px" />
      <div className="stack" style={{ gap: 14 }}>
        <div><div className="between"><h2>{s.status === "approved" ? <Link href={siteLink(`/projects/shared/${s.slug}`)}>{s.title}</Link> : s.title}</h2><Pill status={s.status} /></div>
          <p className="small muted">Shown as {s.maker_name}. Sent by {s.email}, {dateTime(s.submitted_at)}</p></div>
        <p className="price">{s.price ? inr(s.price) : "No price"}{!s.offer_id && s.stock && <span className="small muted"> {s.stock} to sell</span>}</p>
        <p><b>{s.summary}</b></p><p className="written">{s.description}</p>
        <div><h3>Parts</h3><ul className="small">{d.parts.filter((x) => x.shared_id === s.id).map((x) => <li key={x.product_id}>{x.quantity} × {x.name} <span className="muted">({x.mpn})</span></li>)}</ul></div>
        {s.review_note && <p className="small">Reason given: {s.review_note}</p>}
        {s.status === "pending" && <div className="row"><ActionForm action={projectDecision} className="inline"><Hidden id={s.id} revision={String(s.revision)} to="approved" /><Submit small>Approve project</Submit></ActionForm>
          <details><summary className="small">Reject</summary><ActionForm action={projectDecision}><Hidden id={s.id} revision={String(s.revision)} to="rejected" /><Field name="note" label="Reason" hint="The seller will see this." /><div><Submit small tone="danger">Reject project</Submit></div></ActionForm></details></div>}
        {s.status === "approved" && <details><summary className="small">Take down</summary><ActionForm action={projectDecision}><Hidden id={s.id} revision={String(s.revision)} to="removed" /><Field name="note" label="Reason" hint="The seller will see this." /><div><Submit small tone="danger">Take project down</Submit></div></ActionForm></details>}
      </div></section>)}</>;
}
