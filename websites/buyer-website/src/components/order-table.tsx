import Link from "next/link";
import type { OrderRow } from "@/server/orders";
import { dateTime, inr } from "@/lib/format";
import { Pill, Table } from "./ui";

export const OrderTable = ({ rows }: { rows: OrderRow[] }) => <Table caption="Your orders" head={["Order", "Placed", "Sellers", "Status", ["Total", "num"]]} empty="You have not placed any orders yet."
  rows={rows.map((o) => ({ key: o.id, cells: [<Link key="a" href={`/account/orders/${o.id}`}>{o.number}</Link>, dateTime(o.created_at), o.sellers.join(", "), <span key="s" className="row">{[...new Set(o.statuses)].map((s) => <Pill key={s} status={s} />)}</span>, inr(o.total_paise)] }))} />;
