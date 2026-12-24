import Link from "next/link";
import { adminDb } from "@/server/admin-db";
import { sql } from "@/server/db";
import { Table } from "@/components/ui";
import { dateTime } from "@/lib/format";

export const metadata = { title: "Audit log" };
export default async function Page({ searchParams }: { searchParams: Promise<{ before?: string }> }) {
  const before = Number((await searchParams).before) || Number.MAX_SAFE_INTEGER;
  const rows = await adminDb((db) => db.many<{ id: number; actor_email: string; action: string; entity: string; entity_id: string | null; detail: object; created_at: string }>(sql`SELECT * FROM audit_logs WHERE id < ${before} ORDER BY id DESC LIMIT 100`));
  return <><div><h1>Audit log</h1><p className="muted" style={{ marginTop: 6 }}>Entries cannot be edited or deleted.</p></div><Table caption="Audit log" head={["Time", "Who", "Action", "Record", "Details"]} empty="No entries." rows={rows.map((r) => ({ key: String(r.id), cells: [dateTime(r.created_at), r.actor_email, r.action, <span key="e" className="small">{r.entity}<br /><span className="muted">{r.entity_id}</span></span>, <span key="d" className="small" style={{ overflowWrap: "anywhere" }}>{JSON.stringify(r.detail)}</span>] }))} />{rows.length === 100 && <p><Link href={`/admin/audit?before=${rows.at(-1)!.id}`}>Older entries</Link></p>}</>;
}
