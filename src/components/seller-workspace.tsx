import type { ReactNode } from "react";
import { BadgeCheck, Bell, Boxes, ChartColumn, FileText, IndianRupee, LayoutDashboard, Lightbulb, Package, ShoppingBag, Store, Tag, Truck, Wallet } from "lucide-react";
import { asActor, sql } from "@/server/db";
import { sellerFigures } from "@/server/sellers";
import { currentActor, requireSeller } from "@/server/session";
import { Workspace } from "./workspace";

export async function SellerWorkspace({ children }: { children: ReactNode }) {
  const s = await requireSeller();
  const { f, unread } = await asActor(await currentActor(), async (db) => ({ f: await sellerFigures(db, s.seller.id), unread: (await db.one<{ n: number }>(sql`SELECT count(*) AS n FROM notifications WHERE user_id = ${s.user.id} AND read_at IS NULL`)).n }));
  return <Workspace site="seller" label="Seller portal" who={s.seller.name} dashboard={["/seller", "Dashboard", LayoutDashboard]} foot={["/seller/notifications", "Notifications", Bell, unread]} groups={[
    ["Selling", [["/seller/orders", "Orders", ShoppingBag, f.open], ["/seller/products", "Products", Package], ["/seller/inventory", "Inventory", Boxes, f.low], ["/seller/pricing", "Pricing", IndianRupee], ["/seller/offers", "Offers", Tag], ["/seller/projects", "Projects", Lightbulb]]],
    ["Money", [["/seller/payouts", "Payouts", Wallet], ["/seller/analytics", "Sales analytics", ChartColumn], ["/seller/reports", "Reports", FileText]]],
    ["Your business", [["/seller/store", "Store profile", Store], ["/seller/settings", "Delivery and settings", Truck], ["/seller/verification", "Verification", BadgeCheck]]],
  ]}>{children}</Workspace>;
}
