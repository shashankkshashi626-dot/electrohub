import Link from "next/link";
import { adminDb } from "@/server/admin-db";
import { sql } from "@/server/db";
import { date } from "@/lib/format";
import { Pill, Table } from "./ui";

export async function SellerList({ status, empty }: { status: string; empty: string }) {
  const rows = await adminDb((db) => db.many<{ id: string; business_name: string; business_type: string; city: string; state: string; status: string; created_at: string; docs: number; active: number }>(sql`SELECT s.*, (SELECT count(*) FROM seller_documents d WHERE d.seller_id = s.id) AS docs, (SELECT count(*) FROM seller_products p WHERE p.seller_id = s.id AND p.status = 'active') AS active FROM sellers s WHERE ${status} = '' OR s.status = ${status} ORDER BY s.created_at DESC LIMIT 300`));
  return <Table caption="Sellers" head={["Business", "Location", "Applied", ["Documents", "num"], ["Active listings", "num"], "Status"]} empty={empty} rows={rows.map((s) => ({ key: s.id, cells: [<span key="n"><Link href={`/admin/sellers/${s.id}`}>{s.business_name}</Link><p className="small muted">{s.business_type}</p></span>, `${s.city}, ${s.state}`, date(s.created_at), s.docs, s.active, <Pill key="p" status={s.status} />] }))} />;
}
