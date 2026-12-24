import Link from "next/link";
import { asActor, sql } from "@/server/db";
import { customerOrders } from "@/server/orders";
import { currentActor, requireUser } from "@/server/session";
import { resendVerification } from "@/actions/account";
import { ActionForm, Submit } from "@/components/form";
import { OrderTable } from "@/components/order-table";
import { Stats } from "@/components/ui";

export const metadata = { title: "Your account" };
export default async function Page() {
  const { user } = await requireUser();
  const d = await asActor(await currentActor(), async (db) => ({ orders: await customerOrders(db, user.id, 5), c: await db.one<{ orders: number; open: number; wishes: number }>(sql`
    SELECT (SELECT count(*) FROM orders WHERE customer_id = ${user.id}) AS orders, (SELECT count(*) FROM seller_orders WHERE customer_id = ${user.id} AND status IN ('awaiting_payment','new','accepted','processing','shipped')) AS open,
      (SELECT count(*) FROM wishlist_items i JOIN wishlists w ON w.id = i.wishlist_id WHERE w.user_id = ${user.id}) AS wishes`) }));
  return <><h1>Hello, {user.name}</h1>
    {!user.verified && <div className="notice warn"><p>Your email address {user.email} is not confirmed yet.</p><ActionForm action={resendVerification} className="inline"><Submit small tone="plain">Send confirmation email</Submit></ActionForm></div>}
    <Stats items={[{ label: "Orders", value: d.c.orders, href: "/account/orders" }, { label: "Deliveries in progress", value: d.c.open, href: "/account/orders" }, { label: "Wishlist", value: d.c.wishes, href: "/account/wishlist" }]} />
    <div className="between"><h2>Recent orders</h2><Link href="/account/orders">All orders</Link></div><OrderTable rows={d.orders} /></>;
}
