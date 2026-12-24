import { count, inr } from "@/lib/format";
import { Stats, Table } from "./ui";

export function SalesReport({ days, products }: { days: { day: string; orders: number; total: number }[]; products: { name: string; mpn: string; units: number; total: number }[] }) {
  const max = Math.max(1, ...days.map((d) => d.total)), total = days.reduce((a, d) => a + d.total, 0), orders = days.reduce((a, d) => a + d.orders, 0);
  return <><Stats items={[{ label: "Sales", value: inr(total) }, { label: "Orders", value: orders }, { label: "Average order", value: orders ? inr(Math.round(total / orders)) : "None yet" }]} /><p className="small muted">Order value including delivery and tax. Unpaid, cancelled and returned orders are left out.</p>
    <h2>Sales over time</h2><Table caption="Sales over time" head={["Period", ["Orders", "num"], ["Sales", "num"], ""]} empty="No sales in this period." rows={days.map((d) => ({ key: d.day, cells: [d.day, d.orders, inr(d.total), <div key="b" style={{ minWidth: 140 }} aria-hidden><div className="bar" style={{ width: `${(100 * d.total) / max}%` }} /></div>] }))} />
    <h2>Products sold</h2><Table caption="Products sold" head={["Product", ["Units", "num"], ["Item sales", "num"]]} empty="No products sold in this period." rows={products.map((p) => ({ key: p.mpn + p.name, cells: [<span key="n">{p.name}<p className="small muted">{p.mpn}</p></span>, count(p.units, "unit"), inr(p.total)] }))} /></>;
}
