import { asActor, sql } from "@/server/db";
import { currentActor, requireUser } from "@/server/session";
import { Portal } from "@/components/portal";
import { siteLink } from "@/lib/sites";

export const metadata = { robots: { index: false } };
export default async function Layout({ children }: { children: React.ReactNode }) {
  const s = await requireUser();
  const { n } = await asActor(await currentActor(), (db) => db.one<{ n: number }>(sql`SELECT count(*) AS n FROM notifications WHERE user_id = ${s.user.id} AND read_at IS NULL`));
  return <Portal label="Your account" links={[["/account", "Dashboard"], ["/account/orders", "My orders"], ["/account/wishlist", "My wishlist"], ["/cart", "Shopping cart"], ["/account/addresses", "Saved addresses"], ["/account/notifications", "Notifications", n || null], ["/account/profile", "My profile"], ["/account/settings", "Account settings"],
    ...(s.seller ? [[s.seller.status === "approved" ? siteLink("/seller") : "/seller/verification", "Seller portal"] as [string, string]] : []), ...(s.user.role === "admin" ? [[siteLink("/admin"), "Administration"] as [string, string]] : [])]}>{children}</Portal>;
}
