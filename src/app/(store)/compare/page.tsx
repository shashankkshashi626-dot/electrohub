import type { Metadata } from "next";
import Link from "next/link";
import { asActor, asPublic, sql } from "@/server/db";
import { cardsByIds, specsOf } from "@/server/catalogue";
import { currentActor, getSession } from "@/server/session";
import { clearCompare, deleteComparison, openComparison, readCompare, saveComparison, toggleCompare } from "@/actions/preferences";
import { ActionForm, Field, Hidden, Submit } from "@/components/form";
import { Pic } from "@/components/pic";
import { Empty } from "@/components/ui";
import { date, inr } from "@/lib/format";
import { SECTIONS } from "@/lib/resources";

export const metadata: Metadata = { title: "Compare products", description: "Compare two to four electronic components side by side.", alternates: { canonical: "/compare" } };
export default async function Page() {
  const ids = await readCompare(), session = await getSession(), actor = await currentActor();
  const items = await asPublic(async (db) => { const c = await cardsByIds(db, ids), out = []; for (const p of c) out.push({ ...p, specs: await specsOf(db, p.id) }); return out; });
  const saved = session ? await asActor(actor, (db) => db.many<{ id: string; name: string; created_at: string; n: number }>(sql`SELECT id, name, created_at, cardinality(product_ids) AS n FROM comparison_lists WHERE user_id = ${session.user.id} ORDER BY created_at DESC LIMIT 20`)) : [];
  const defs = new Map(items.flatMap((p) => p.specs.map((s) => [s.key, s])));
  const groups = SECTIONS.map(([key, label]) => ({ label, rows: [...defs.values()].filter((d) => d.section === key) })).filter((g) => g.rows.length);
  const row = (label: string, values: (string | null)[]) => {
    const known = values.filter((v) => v !== null), diff = new Set(known).size > 1 || (known.length > 0 && known.length < values.length);
    return <tr key={label} className={diff ? "diff" : undefined}><th scope="row">{label}</th>{values.map((v, i) => <td key={i}>{v ?? <span className="unknown">Unknown</span>}</td>)}</tr>;
  };
  return (
    <div className="wrap page stack">
      <h1>Compare products</h1>
      {items.length < 2 ? (
        <Empty title={items.length ? `${items[0].mpn} is ready to compare` : "Choose products to compare"}><p>{items.length ? "Add at least one more product." : "Open two to four products and select Compare on each, then come back here."}</p><Link className="btn" href={items.length ? `/categories/${items[0].category_slug}` : "/products"}>Find products</Link></Empty>
      ) : (<>
        <div className="between"><p className="muted">Highlighted rows differ. Unknown means we have no documented value.</p><form action={clearCompare}><button className="linkish">Clear all</button></form></div>
        <div className="scroll" tabIndex={0} role="region" aria-label="Comparison table"><table className="compare-table">
          <thead><tr><th scope="col"><span className="sr">Specification</span></th>{items.map((p) => (
            <th scope="col" key={p.id}><div className="pic"><Pic src={p.image} alt="" /></div><Link href={`/products/${p.slug}`}>{p.name}</Link>
              <ActionForm action={toggleCompare} className="inline" quiet><Hidden productId={p.id} /><Submit tone="link">Remove</Submit></ActionForm></th>))}</tr></thead>
          <tbody>
            {row("Manufacturer", items.map((p) => p.manufacturer))}
            {row("Model", items.map((p) => p.mpn))}
            {row("Category", items.map((p) => p.category))}
            {items.some((p) => p.best) && <tr><th scope="row">Best offer</th>{items.map((p) => <td key={p.id}>{p.best ? inr(p.best.price) : "No offers"}</td>)}</tr>}
          </tbody>
          {groups.map((g) => <tbody key={g.label}><tr><th scope="colgroup" colSpan={items.length + 1} style={{ background: "var(--bg-2)" }}>{g.label}</th></tr>{g.rows.map((d) => row(d.label, items.map((p) => p.specs.find((s) => s.key === d.key)?.text ?? null)))}</tbody>)}
        </table></div>
        {items.length === 2 && <p><Link href={`/tools/compatibility?a=${items[0].slug}&b=${items[1].slug}`}>Check whether these two parts can be connected</Link></p>}
        {session ? <div className="panel"><h2>Save this comparison</h2><ActionForm action={saveComparison} resetOnSuccess><Field name="name" label="Name" maxLength={80} placeholder="ADC options for the data logger" /><div><Submit tone="blue">Save comparison</Submit></div></ActionForm></div>
          : <p className="muted"><Link href="/login?next=/compare">Log in</Link> to save this comparison.</p>}
      </>)}
      {saved.length > 0 && <section className="panel"><h2>Saved comparisons</h2><ul className="list">{saved.map((s) => <li key={s.id} className="between"><span><b>{s.name}</b> <span className="muted small">{s.n} products, {date(s.created_at)}</span></span>
        <span className="row"><form action={openComparison}><Hidden id={s.id} /><button className="linkish">Open</button></form><form action={deleteComparison}><Hidden id={s.id} /><button className="linkish">Delete</button></form></span></li>)}</ul></section>}
    </div>
  );
}
