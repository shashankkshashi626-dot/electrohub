import Link from "next/link";
import { adminDb } from "@/server/admin-db";
import { sql } from "@/server/db";
import { env } from "@/server/env";
import { mailConfigured } from "@/server/mail";
import { readSettings } from "@/server/settings";
import { Stats } from "@/components/ui";
import { OrderStages, Queue } from "@/components/workspace";
import { count, dateTime, inr } from "@/lib/format";

export const metadata = { title: { absolute: "Dashboard | Ohmnest Admin" } };

/** "seller.approved" -> "Seller approved" */
const actionText = (a: string) => { const t = a.replace(/[._]/g, " "); return t[0].toUpperCase() + t.slice(1); };

export default async function Page() {
  const d = await adminDb(async (db) => ({ s: await readSettings(db), rates: await db.one<{ tax: boolean; commission: boolean }>(sql`SELECT EXISTS (SELECT 1 FROM tax_rules) AS tax, EXISTS (SELECT 1 FROM commission_rules) AS commission`), drafts: (await db.one<{ n: number }>(sql`SELECT count(*) AS n FROM content_pages WHERE is_draft`)).n,
    c: await db.one<{ customers: number; sellers: number; products: number; priced: number; orders: number; revenue: number }>(sql`SELECT (SELECT count(*) FROM users WHERE role = 'customer') AS customers, (SELECT count(*) FROM sellers WHERE status = 'approved') AS sellers, (SELECT count(*) FROM products WHERE status = 'approved' AND kind = 'part') AS products, (SELECT count(DISTINCT sp.product_id) FROM seller_products sp JOIN sellers s ON s.id = sp.seller_id JOIN products p ON p.id = sp.product_id WHERE sp.status = 'active' AND s.status = 'approved' AND p.status = 'approved' AND p.kind = 'part') AS priced, (SELECT count(*) FROM orders WHERE status = 'placed') AS orders,
      ((SELECT coalesce(sum(amount_paise), 0) FROM payments WHERE status = 'captured' AND NOT test_mode) - (SELECT coalesce(sum(f.amount_paise), 0) FROM refunds f JOIN payments p ON p.id = f.payment_id WHERE f.status = 'processed' AND NOT p.test_mode))::bigint AS revenue`),
    w: await db.one<{ applications: number; products: number; offers: number; refunds: number; messages: number; projects: number }>(sql`SELECT (SELECT count(*) FROM shared_projects WHERE status = 'pending') AS projects, (SELECT count(*) FROM sellers WHERE status = 'pending') AS applications, (SELECT count(*) FROM products WHERE status = 'pending') AS products, (SELECT count(*) FROM seller_products sp JOIN products p ON p.id = sp.product_id WHERE sp.status = 'pending' AND p.status = 'approved') AS offers, (SELECT count(*) FROM refunds WHERE status IN ('requested','failed')) AS refunds, (SELECT count(*) FROM contact_messages WHERE resolved_at IS NULL) AS messages`),
    stages: await db.many<{ status: string; n: number }>(sql`SELECT status, count(*) AS n FROM seller_orders GROUP BY status`),
    log: await db.many<{ id: number; actor_email: string | null; action: string; created_at: string }>(sql`SELECT id, actor_email, action, created_at FROM audit_logs ORDER BY id DESC LIMIT 6`) }));
  const setup: [boolean, string, string][] = [
    [d.s.codEnabled || !!env.razorpay, "Turn on a payment method, or customers cannot place orders", "/admin/settings"], [d.s.taxMode !== "off", "Set how tax is calculated, after advice from a tax professional", "/admin/settings"], [d.rates.commission, "Set a commission rate", "/admin/commission"],
    [d.drafts === 0, d.drafts ? `Complete and publish ${count(d.drafts, "policy page")}` : "Publish the policy pages", "/admin/content"], [!!d.s.supportEmail, "Add a support email address", "/admin/settings"], [mailConfigured(), "Connect an email provider", "/admin/settings"], [!!env.razorpay, "Add Razorpay keys to accept online payments", "/admin/settings"]];
  const done = setup.filter(([ok]) => ok).length;
  return <><h1>Dashboard</h1>
    <Queue empty="Nothing needs a decision. Seller applications, price offers, projects, refunds and customer messages appear here." items={[
      [d.w.applications, "seller application to review", "seller applications to review", "/admin/verification"], [d.w.offers, "price offer to review", "price offers to review", "/admin/products"], [d.w.products, "new product to review", "new products to review", "/admin/products?status=pending"], [d.w.projects, "project to review", "projects to review", "/admin/projects"], [d.w.refunds, "refund to review", "refunds to review", "/admin/refunds"], [d.w.messages, "customer message to answer", "customer messages to answer", "/admin/content?tab=messages"]]} />
    <section className="panel"><div className="between"><h2>Orders by stage</h2><Link href="/admin/orders">All orders</Link></div>
      <OrderStages base="/admin/orders" counts={d.stages} others={["awaiting_payment", "return_requested", "returned", "cancelled"]} />
      <p className="small muted">An order with items from two sellers counts once for each seller.</p></section>
    <Stats items={[{ label: "Payments received, less refunds", value: inr(d.c.revenue), href: "/admin/payments" }, { label: "Orders placed", value: d.c.orders, href: "/admin/orders" }, { label: "Products with a price", value: `${d.c.priced} of ${d.c.products}`, href: "/admin/products" }, { label: "Approved sellers", value: d.c.sellers, href: "/admin/sellers" }, { label: "Customers", value: d.c.customers, href: "/admin/customers" }]} />
    {env.razorpay?.test && <p className="small muted">Test payments are left out of the amount received.</p>}
    <div className="split">{done < setup.length && <section className="panel"><div className="between"><h2>Before you launch</h2><span className="muted small">{done} of {setup.length} done</span></div><ul className="todo">{setup.map(([ok, text, href]) => <li key={text} className={ok ? "done" : undefined}><i aria-hidden />{ok ? <span>{text}<span className="sr"> (done)</span></span> : <Link href={href}>{text}</Link>}</li>)}</ul></section>}
      <section className="panel"><div className="between"><h2>Latest activity</h2><Link href="/admin/audit">Audit log</Link></div>{d.log.length ? <ul className="list">{d.log.map((l) => <li key={l.id}><b>{actionText(l.action)}</b><p className="small muted">{l.actor_email ?? "System"}, {dateTime(l.created_at)}</p></li>)}</ul> : <p className="muted">No activity yet.</p>}</section></div></>;
}
