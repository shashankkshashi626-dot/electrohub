import Link from "next/link";
import { type Db, sql } from "@/server/db";
import { dateTime, inr } from "@/lib/format";
import { Pill, Table } from "./ui";

export type SellerOrderRow = { id: string; order_number: string; status: string; total_paise: number; created_at: string; items: number; city: string; payment_method: string };
export const sellerOrderRows = (db: Db, sellerId: string, status = "") => db.many<SellerOrderRow>(sql`
  SELECT o.id, o.order_number, o.status, o.total_paise, o.created_at, o.payment_method, o.ship_to->>'city' AS city, (SELECT sum(quantity) FROM order_items i WHERE i.seller_order_id = o.id) AS items
  FROM seller_orders o WHERE o.seller_id = ${sellerId} AND o.status <> 'awaiting_payment' ${status ? sql`AND o.status = ${status}` : sql``} ORDER BY o.created_at DESC LIMIT 300`);
export const SellerOrders = ({ rows }: { rows: SellerOrderRow[] }) => <Table caption="Orders" head={["Order", "Received", "Deliver to", "Payment", ["Units", "num"], ["Total", "num"], "Status"]} empty="No orders here yet." rows={rows.map((o) => ({ key: o.id, cells: [<Link key="l" href={`/seller/orders/${o.id}`}>{o.order_number}</Link>, dateTime(o.created_at), o.city, o.payment_method === "cod" ? "Cash on delivery" : "Paid online", o.items, inr(o.total_paise), <Pill key="s" status={o.status} />] }))} />;
