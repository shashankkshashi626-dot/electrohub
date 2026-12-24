import { requireAdmin } from "@/server/session";
import { SellerList } from "@/components/seller-list";
import { Tabs } from "@/components/ui";
export const metadata = { title: "Sellers" };
export default async function Page({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  await requireAdmin();
  const { status = "" } = await searchParams;
  return <><h1>Sellers</h1><Tabs base="/admin/sellers" current={status} items={[["", "All"], ["approved", "Approved"], ["pending", "Pending"], ["suspended", "Suspended"], ["rejected", "Rejected"]]} /><SellerList status={status} empty="No sellers here." /></>;
}
