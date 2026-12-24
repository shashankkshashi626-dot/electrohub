import { adminDb } from "@/server/admin-db";
import { sql } from "@/server/db";
import { saveCategory } from "@/actions/admin";
import { ActionForm, Check, Field, Hidden, Submit } from "@/components/form";
import { count } from "@/lib/format";

export const metadata = { title: "Categories" };
type C = { id: string; name: string; description: string; sort: number; active: boolean; n: number };
const Fields = ({ c }: { c?: C }) => <><div className="cols"><Field name="name" label="Name" defaultValue={c?.name} maxLength={80} /><Field name="sort" label="Position" type="number" min={0} defaultValue={c?.sort ?? 99} /></div><Field name="description" label="Description" defaultValue={c?.description} maxLength={240} /><Check name="active" label="Show in the store" defaultChecked={c?.active ?? true} /></>;
export default async function Page() {
  const rows = await adminDb((db) => db.many<C>(sql`SELECT c.*, (SELECT count(*) FROM products p WHERE p.category_id = c.id AND p.status = 'approved') AS n FROM categories c ORDER BY c.sort, c.name`));
  return <><div><h1>Categories</h1><p className="muted" style={{ marginTop: 6 }}>Hiding a category also hides its products.</p></div><div className="panel"><ul className="list">{rows.map((c) => <li key={c.id}><details><summary><b>{c.name}</b> <span className="muted small">{count(c.n, "product")}{!c.active && ", hidden"}</span></summary><div style={{ marginTop: 14 }}><ActionForm action={saveCategory}><Hidden id={c.id} /><Fields c={c} /><div><Submit small tone="blue">Save category</Submit></div></ActionForm></div></details></li>)}</ul></div>
    <section className="panel"><h2>Add a category</h2><ActionForm action={saveCategory} resetOnSuccess><Fields /><div><Submit>Add category</Submit></div></ActionForm></section></>;
}
