import { adminDb } from "@/server/admin-db";
import { PERIODS, periodOf, salesByDay, topProducts, topSellers } from "@/server/reports";
import { SalesReport } from "@/components/sales-report";
import { Table, Tabs } from "@/components/ui";
import { inr } from "@/lib/format";

export const metadata = { title: "Reports" };
export default async function Page({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const days = periodOf((await searchParams).days), d = await adminDb(async (db) => ({ days: await salesByDay(db, days), products: await topProducts(db, days), sellers: await topSellers(db, days) }));
  return <><div className="between"><h1>Reports</h1><a className="btn plain" href={`/admin/reports/export?days=${days}`} download>Export order lines</a></div><Tabs base="/admin/reports" param="days" current={String(days)} items={PERIODS} /><SalesReport days={d.days} products={d.products} /><h2>Sellers</h2><Table caption="Sellers" head={["Seller", ["Orders", "num"], ["Sales", "num"], ["Commission", "num"]]} empty="No sales in this period." rows={d.sellers.map((s) => ({ key: s.name, cells: [s.name, s.orders, inr(s.total), inr(s.commission)] }))} /></>;
}
