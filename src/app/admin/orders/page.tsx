import Link from "next/link";
import { adminDb } from "@/server/admin-db";
import { sql } from "@/server/db";
import { Pill, Table, Tabs } from "@/components/ui";
import { SELLER_ORDER_STATUSES, STATUS_LABEL } from "@/lib/order-state";
import { dateTime, inr } from "@/lib/format";

export const metadata = { title: "Orders" };
export default async function Page({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status = "" } = await searchParams;
  const rows = await adminDb((db) => db.many<{ id: string; number: string; email: string; created_at: string; total_paise: number; payment_method: string; parts: string[] }>(sql`SELECT o.id, o.number, u.email, o.created_at, o.total_paise, o.payment_method, array_agg(so.status) AS parts FROM orders o JOIN users u ON u.id = o.customer_id JOIN seller_orders so ON so.order_id = o.id GROUP BY o.id, u.email HAVING ${status} = '' OR ${status} = ANY(array_agg(so.status)) ORDER BY o.created_at DESC LIMIT 300`));
  return <><h1>Orders</h1><Tabs base="/admin/orders" current={status} items={[["", "All"], ...SELLER_ORDER_STATUSES.map((s) => [s, STATUS_LABEL[s]] as [string, string])]} /><Table caption="Orders" head={["Order", "Customer", "Placed", "Payment", "Status", ["Total", "num"]]} empty="No orders here." rows={rows.map((o) => ({ key: o.id, cells: [<Link key="l" href={`/admin/orders/${o.id}`}>{o.number}</Link>, o.email, dateTime(o.created_at), o.payment_method === "cod" ? "Cash on delivery" : "Online", <span key="s" className="row">{[...new Set(o.parts)].map((p) => <Pill key={p} status={p} />)}</span>, inr(o.total_paise)] }))} /></>;
}
