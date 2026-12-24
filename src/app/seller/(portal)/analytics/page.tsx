import { asActor } from "@/server/db";
import { PERIODS, periodOf, salesByDay, topProducts } from "@/server/reports";
import { currentActor, requireSeller } from "@/server/session";
import { SalesReport } from "@/components/sales-report";
import { Tabs } from "@/components/ui";

export const metadata = { title: "Sales analytics" };
export default async function Page({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const s = await requireSeller(), days = periodOf((await searchParams).days);
  const d = await asActor(await currentActor(), async (db) => ({ days: await salesByDay(db, days, s.seller.id), products: await topProducts(db, days, s.seller.id) }));
  return <><h1>Sales analytics</h1><Tabs base="/seller/analytics" param="days" current={String(days)} items={PERIODS} /><SalesReport {...d} /></>;
}
