import Link from "next/link";
import { adminDb } from "@/server/admin-db";
import { sql } from "@/server/db";
import { readSettings } from "@/server/settings";
import { deleteRate, saveRate } from "@/actions/admin";
import { ActionForm, Field, Hidden, Select, Submit } from "@/components/form";
import { Table } from "@/components/ui";
import { percent } from "@/lib/format";

export const metadata = { title: "Commission and tax" };
type R = { id: string; name: string | null; rate_bps: number };
const Block = ({ table, title, rows, cats, children }: { cats: { value: string; label: string }[]; table: "tax" | "commission"; title: string; rows: R[]; children: React.ReactNode }) => <section className="panel stack"><h2>{title}</h2>{children}<Table caption={title} head={["Applies to", ["Rate", "num"], ""]} empty="No rates set." rows={rows.map((r) => ({ key: r.id, cells: [r.name ?? "All other categories", percent(r.rate_bps), <ActionForm key="d" action={deleteRate} className="inline" confirm="Delete this rate?"><Hidden table={table} id={r.id} /><Submit tone="link">Delete</Submit></ActionForm>] }))} />
    <ActionForm action={saveRate} resetOnSuccess><Hidden table={table} /><div className="cols"><Select name="categoryId" label="Category" required={false} placeholder="All other categories" options={cats} /><Field name="rate" label="Rate (%)" inputMode="decimal" /></div><div><Submit tone="blue" small>Save rate</Submit></div></ActionForm></section>;
export default async function Page() {
  const d = await adminDb(async (db) => ({ s: await readSettings(db), cats: await db.many<{ value: string; label: string }>(sql`SELECT id AS value, name AS label FROM categories ORDER BY sort`), commission: await db.many<R>(sql`SELECT r.id, c.name, r.rate_bps FROM commission_rules r LEFT JOIN categories c ON c.id = r.category_id ORDER BY c.sort NULLS FIRST`), tax: await db.many<R>(sql`SELECT r.id, c.name, r.rate_bps FROM tax_rules r LEFT JOIN categories c ON c.id = r.category_id ORDER BY c.sort NULLS FIRST`) }));
  return <><h1>Commission and tax</h1><p className="notice">These rates are yours to decide. Have them reviewed by a legal and tax professional before you launch. Changes apply to new orders only.</p>
    <Block cats={d.cats} table="commission" title="Commission" rows={d.commission}><p className="muted">Charged on the item price, not on delivery or tax. Without a rate, no commission is recorded.</p></Block>
    <Block cats={d.cats} table="tax" title="Tax rates" rows={d.tax}><p className="muted">Tax calculation is {d.s.taxMode === "off" ? <><b>off</b>, so these rates are not used yet. Turn it on in <Link href="/admin/settings">platform settings</Link>.</> : <><b>on</b>. Prices {d.s.taxMode === "inclusive" ? "include" : "exclude"} tax. Products in a category without a rate cannot be ordered.</>} Tax applies to items only, not to delivery.</p></Block></>;
}
