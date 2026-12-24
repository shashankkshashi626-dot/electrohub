import Form from "next/form";
import { adminDb } from "@/server/admin-db";
import { sql } from "@/server/db";
import { toggleUser } from "@/actions/admin";
import { ActionForm, Hidden, Submit } from "@/components/form";
import { Pill, Table } from "@/components/ui";
import { date } from "@/lib/format";

export const metadata = { title: "Customers" };
export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const q = ((await searchParams).q ?? "").trim().toLowerCase().slice(0, 100), like = `%${q.replace(/[\\%_]/g, "\\$&")}%`;
  const rows = await adminDb((db) => db.many<{ id: string; email: string; role: string; status: string; name: string | null; created_at: string; verified: boolean; orders: number }>(sql`SELECT u.id, u.email, u.role, u.status, p.full_name AS name, u.created_at, u.email_verified_at IS NOT NULL AS verified, (SELECT count(*) FROM orders o WHERE o.customer_id = u.id) AS orders FROM users u LEFT JOIN user_profiles p ON p.user_id = u.id WHERE ${q} = '' OR u.email LIKE ${like} OR lower(p.full_name) LIKE ${like} ORDER BY u.created_at DESC LIMIT 200`));
  return <><h1>Customers</h1><Form action="/admin/customers" className="row"><label className="sr" htmlFor="cq">Search customers</label><input id="cq" name="q" type="search" defaultValue={q} placeholder="Name or email" style={{ maxWidth: 340 }} /><button className="btn blue">Search</button></Form>
    <Table caption="Accounts" head={["Name", "Role", "Joined", ["Orders", "num"], "Status", ""]} empty="No accounts match." rows={rows.map((u) => ({ key: u.id, cells: [<span key="n">{u.name}<p className="small muted">{u.email}{!u.verified && ", email not confirmed"}</p></span>, u.role, date(u.created_at), u.orders, <Pill key="s" status={u.status} />, u.role === "admin" ? "" : <ActionForm key="a" action={toggleUser} className="inline" confirm={u.status === "active" ? `Disable ${u.email}? They will be logged out and cannot log in.` : undefined}><Hidden id={u.id} /><Submit tone="link">{u.status === "active" ? "Disable" : "Enable"}</Submit></ActionForm>] }))} /></>;
}
