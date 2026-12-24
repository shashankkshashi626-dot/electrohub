import Link from "next/link";
import { readCompare } from "@/actions/preferences";
import Form from "next/form";
import { asPublic } from "@/server/db";
import { type Query, searchCatalogue } from "@/server/catalogue";
import { count, rupeesToPaise } from "@/lib/format";
import { Collapse } from "./collapse";
import { FilterForm } from "./filter-form";
import { AutoSubmitSelect } from "./form";
import { Grid } from "./product-card";

export type Params = Record<string, string | string[] | undefined>;
const list = (v: string | string[] | undefined) => (v === undefined ? [] : Array.isArray(v) ? v : [v]).filter(Boolean).slice(0, 20);
const first = (v: string | string[] | undefined) => list(v)[0];
const FIXED = new Set(["q", "category", "manufacturer", "volts", "min", "max", "stock", "sort", "page"]);
const SORTS = [["relevance", "Relevance"], ["name", "Name"], ["price-asc", "Price: Low to High"], ["price-desc", "Price: High to Low"], ["newest", "Recently Added"]];

/** Filters left out of a category, by category slug. */
const HIDDEN: Record<string, string[]> = { "processors-gpus": ["interface"] };

export async function Catalogue({ base, params: given, category, defaultSort = "relevance" }: { base: string; params: Params; category?: string; defaultSort?: string }) {
  const hidden = HIDDEN[category ?? first(given.category) ?? ""] ?? [];
  // An old link may still carry a hidden filter. Drop it, or it would narrow the list with no way to turn it off.
  const params: Params = Object.fromEntries(Object.entries(given).filter(([k]) => !hidden.includes(k)));
  const volts = Number(first(params.volts));
  const specs = Object.fromEntries(Object.entries(params).filter(([k]) => !FIXED.has(k) && /^[a-z_]{2,30}$/.test(k)).map(([k, v]) => [k, list(v)]));
  const q: Query = {
    q: first(params.q)?.slice(0, 120), category: category ?? first(params.category), manufacturer: list(params.manufacturer), specs,
    volts: volts > 0 && volts < 1000 ? volts : undefined, minPaise: rupeesToPaise(first(params.min) ?? "") ?? undefined, maxPaise: rupeesToPaise(first(params.max) ?? "") ?? undefined,
    inStock: first(params.stock) === "1", sort: first(params.sort) ?? defaultSort, page: Number(first(params.page)) || 1,
  };
  const [r, comparing] = await Promise.all([asPublic((db) => searchCatalogue(db, q)), readCompare()]);
  const facets = r.facets.filter((f) => !(category && f.key === "category") && !hidden.includes(f.key));
  const chosen = (key: string): string[] => key === "category" ? (q.category ? [q.category] : []) : key === "manufacturer" ? q.manufacturer : key === "volts" ? (q.volts ? [String(q.volts)] : []) : (specs[key] ?? []);
  const href = (change: Record<string, string | string[] | undefined>) => {
    const u = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...params, page: undefined, ...change })) for (const x of list(v)) u.append(k, x);
    return u.size ? `${base}?${u}` : base;
  };
  const active = facets.flatMap((f) => chosen(f.key).map((v) => ({ key: f.key, v, label: f.options.find((o) => o.value === v)?.label ?? v })));
  const keep = (skip: string[]) => Object.entries(params).filter(([k]) => !skip.includes(k) && k !== "page").flatMap(([k, v]) => list(v).map((x) => <input key={k + x} type="hidden" name={k} value={x} />));
  const sorts = SORTS.filter(([v]) => r.hasOffers || !v.startsWith("price"));
  return (
    <div className="catalogue">
      <Collapse label="Filters" className="filters">
        <FilterForm action={base} key={JSON.stringify(params)}>
          {q.q && <input type="hidden" name="q" value={q.q} />}
          {params.sort && <input type="hidden" name="sort" value={q.sort} />}
          {facets.map((f) => {
            const single = f.key === "volts" || f.key === "category", on = chosen(f.key);
            return (
              <fieldset key={f.key}><legend>{f.label}</legend><div className="opts">
                {f.options.map((o) => (
                  <label className="opt" key={o.value}><input type={single ? "radio" : "checkbox"} name={f.key} value={o.value} defaultChecked={on.includes(o.value)} /><span>{o.label}</span><span aria-label={`${o.count} products`}>{o.count}</span></label>))}
              </div>{single && on.length > 0 && <Link className="small" href={href({ [f.key]: undefined })}>Any {f.label.toLowerCase()}</Link>}</fieldset>);
          })}
          {r.hasOffers && <fieldset><legend>Price and stock</legend>
            <div className="two"><label className="small">Minimum ₹<input name="min" inputMode="decimal" defaultValue={first(params.min)} /></label><label className="small">Maximum ₹<input name="max" inputMode="decimal" defaultValue={first(params.max)} /></label></div>
            <label className="opt"><input type="checkbox" name="stock" value="1" defaultChecked={q.inStock} /><span>In stock only</span></label>
          </fieldset>}
          <div className="foot"><button className="btn blue small">Apply filters</button><Link className="small" href={q.q ? `${base}?q=${encodeURIComponent(q.q)}` : base}>Clear all filters</Link></div>
        </FilterForm>
      </Collapse>
      <div>
        <div className="toolbar">
          <p aria-live="polite">{count(r.total, "product")}{q.q && <> for <b>{q.q}</b></>}</p>
          <Form action={base} scroll={false}>{keep(["sort"])}<AutoSubmitSelect name="sort" label="Sort by" value={sorts.some(([v]) => v === q.sort) ? q.sort : "relevance"} options={sorts.map(([value, label]) => ({ value, label }))} /></Form>
        </div>
        {r.partial && r.total > 0 && <p className="notice" style={{ marginBottom: 16 }}>No product matches every word. These match at least one.</p>}
        {active.length > 0 && <ul className="chips">{active.map((a) => <li key={a.key + a.v}><Link className="chip" href={href({ [a.key]: chosen(a.key).filter((x) => x !== a.v) })}>{a.label} <span aria-hidden>×</span><span className="sr">, remove filter</span></Link></li>)}</ul>}
        {r.items.length ? <Grid items={r.items} comparing={comparing} /> : (
          <div className="empty"><h2>No products match</h2>
            <p>{q.q ? "Check the spelling, try the manufacturer's part number, or search for fewer words." : "Remove a filter to see more products."}</p>
            <Link className="btn plain" href="/products">See all products</Link></div>)}
        {r.pages > 1 && <nav className="pager" aria-label="Pages">
          {r.page > 1 && <Link className="btn plain small" href={href({ page: String(r.page - 1) })}>Previous</Link>}
          <span>Page {r.page} of {r.pages}</span>
          {r.page < r.pages && <Link className="btn plain small" href={href({ page: String(r.page + 1) })}>Next</Link>}
        </nav>}
      </div>
    </div>
  );
}
