import Link from "next/link";
import { asActor, sql } from "@/server/db";
import { currentActor, requireUser } from "@/server/session";
import { readNotifications } from "@/actions/account";
import { dateTime } from "@/lib/format";
import { siteLink } from "@/lib/sites";

export const metadata = { title: "Notifications" };
export default async function Page() {
  const { user } = await requireUser();
  const rows = await asActor(await currentActor(), (db) => db.many<{ id: string; title: string; body: string; href: string | null; read_at: string | null; created_at: string }>(sql`SELECT * FROM notifications WHERE user_id = ${user.id} ORDER BY created_at DESC LIMIT 100`));
  return <><div className="between"><h1>Notifications</h1>{rows.some((r) => !r.read_at) && <form action={readNotifications}><button className="linkish">Mark all as read</button></form>}</div>
    {rows.length ? <ul className="panel list">{rows.map((n) => <li key={n.id}><div className="between">{n.href ? <Link href={siteLink(n.href)}><b>{n.title}</b></Link> : <b>{n.title}</b>}{!n.read_at && <span className="pill">New</span>}</div><p>{n.body}</p><p className="small muted">{dateTime(n.created_at)}</p></li>)}</ul> : <div className="empty"><p>Order and account updates will appear here.</p></div>}</>;
}
