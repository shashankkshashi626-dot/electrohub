import { asActor } from "@/server/db";
import { customerOrders } from "@/server/orders";
import { currentActor, requireUser } from "@/server/session";
import { OrderTable } from "@/components/order-table";

export const metadata = { title: "My orders" };
export default async function Page() {
  const { user } = await requireUser();
  return <><h1>My orders</h1><OrderTable rows={await asActor(await currentActor(), (db) => customerOrders(db, user.id))} /></>;
}
