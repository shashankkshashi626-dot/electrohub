import { asActor } from "@/server/db";
import { currentActor, requireSeller } from "@/server/session";
import { SellerOrders, sellerOrderRows } from "@/components/seller-orders";
import { Tabs } from "@/components/ui";
import { SELLER_ORDER_STATUSES, STATUS_LABEL } from "@/lib/order-state";

export const metadata = { title: "Seller orders" };
export default async function Page({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const s = await requireSeller(), { status = "" } = await searchParams, list = SELLER_ORDER_STATUSES.filter((x) => x !== "awaiting_payment");
  return <><h1>Orders</h1><Tabs base="/seller/orders" current={status} items={[["", "All"], ...list.map((x) => [x, STATUS_LABEL[x]] as [string, string])]} /><SellerOrders rows={await asActor(await currentActor(), (db) => sellerOrderRows(db, s.seller.id, list.find((x) => x === status) ?? ""))} /></>;
}
