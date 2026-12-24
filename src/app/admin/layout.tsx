import { BadgeCheck, Bell, ChartColumn, CreditCard, FileText, LayoutDashboard, Lightbulb, Package, PanelsTopLeft, Percent, ScrollText, Settings, ShoppingBag, Store, Tags, Undo2, Users } from "lucide-react";
import { asActor, sql } from "@/server/db";
import { requireAdmin } from "@/server/session";
import { Workspace } from "@/components/workspace";

export const metadata = { title: { template: "%s | Ohmnest Admin", default: "Ohmnest Admin" }, robots: { index: false } };
export default async function Layout({ children }: { children: React.ReactNode }) {
  const { user } = await requireAdmin();
  const n = await asActor({ role: "admin", userId: user.id }, (db) => db.one<{ sellers: number; items: number; refunds: number; messages: number; unread: number; projects: number }>(sql`SELECT (SELECT count(*) FROM shared_projects WHERE status = 'pending') AS projects, (SELECT count(*) FROM sellers WHERE status = 'pending') AS sellers, (SELECT count(*) FROM products WHERE status = 'pending') + (SELECT count(*) FROM seller_products sp JOIN products p ON p.id = sp.product_id WHERE sp.status = 'pending' AND p.status = 'approved') AS items, (SELECT count(*) FROM refunds WHERE status IN ('requested','failed')) AS refunds, (SELECT count(*) FROM contact_messages WHERE resolved_at IS NULL) AS messages, (SELECT count(*) FROM notifications WHERE user_id = ${user.id} AND read_at IS NULL) AS unread`));
  return <Workspace site="admin" label="Administration" who={user.email} dashboard={["/admin", "Dashboard", LayoutDashboard]} foot={["/admin/notifications", "Notifications", Bell, n.unread]} groups={[
    ["Sales", [["/admin/orders", "Orders", ShoppingBag], ["/admin/payments", "Payments", CreditCard], ["/admin/refunds", "Refunds", Undo2, n.refunds], ["/admin/reports", "Reports", ChartColumn]]],
    ["Catalogue", [["/admin/products", "Products", Package, n.items], ["/admin/categories", "Categories", Tags], ["/admin/projects", "Projects", Lightbulb, n.projects]]],
    ["People", [["/admin/verification", "Seller verification", BadgeCheck, n.sellers], ["/admin/sellers", "Sellers", Store], ["/admin/customers", "Customers", Users]]],
    ["Platform", [["/admin/shop", "Shop website", PanelsTopLeft], ["/admin/content", "Content", FileText, n.messages], ["/admin/commission", "Commission and tax", Percent], ["/admin/settings", "Platform settings", Settings], ["/admin/audit", "Audit log", ScrollText]]],
  ]}>{children}</Workspace>;
}