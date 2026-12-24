import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { addBuild } from "@/actions/shop";
import { ActionForm, Hidden, Select, Submit } from "@/components/form";
import { Crumbs } from "@/components/ui";
import { inr } from "@/lib/format";
import { type Build, checkBuild, missing, type Slot, slotOf, SLOTS } from "@/lib/pc-build";
import { cards, type ProductCard, specsOf } from "@/server/catalogue";
import { asPublic, sql } from "@/server/db";

export const metadata: Metadata = { title: "PC builder", description: "Choose the parts for a desktop computer and see whether they fit together and what they cost.", alternates: { canonical: "/tools/pc-builder" } };
const TONE = { compatible: "good", incompatible: "bad", verify: "warn" } as const;
const LABEL = { compatible: "Fits", incompatible: "Does not fit", verify: "Check this yourself" } as const;
const FUNCTIONS = ["Processor", "Motherboard", "Memory", "Graphics card", "SSD", "Hard drive", "Power supply", "Case", "Cooling"];

type Q = Record<string, string | string[] | undefined>;
export default async function Page({ searchParams }: { searchParams: Promise<Q> }) {
  const q = await searchParams, one = (k: string) => (typeof q[k] === "string" ? q[k] : undefined);
  const parts = await asPublic(async (db) => {
    const list = await cards(db, sql`EXISTS (SELECT 1 FROM product_specifications x WHERE x.product_id = p.id AND x.spec_key = 'function' AND x.options && ${FUNCTIONS}::text[])`, sql`o.price NULLS LAST, lower(p.name)`, 500);
    const out: (ProductCard & { slot: Slot; specs: Awaited<ReturnType<typeof specsOf>> })[] = [];
    for (const p of list) { const specs = await specsOf(db, p.id), slot = slotOf(specs); if (slot) out.push({ ...p, slot, specs }); }
    return out;
  });
  const amount = (key: Slot) => Math.min(4, Math.max(1, Math.trunc(Number(one(`${key}_n`))) || 1));
  const chosen = SLOTS.flatMap((s) => { const p = parts.find((x) => x.slot === s.key && x.slug === one(s.key)); return p ? [{ ...s, p, n: "many" in s ? amount(s.key) : 1 }] : []; });
  const build: Build = Object.fromEntries(chosen.map((c) => [c.key, c.p])), findings = checkBuild(build, amount("memory")), lacks = missing(build);
  const buyable = chosen.filter((c) => c.p.best && c.p.in_stock), total = buyable.reduce((a, c) => a + c.p.best!.price * c.n, 0);
  const bad = findings.filter((f) => f.verdict === "incompatible").length, open = findings.filter((f) => f.verdict === "verify").length;
  return (
    <div className="wrap page stack">
      <div><Crumbs items={[["Home", "/"], ["Engineering tools", "/tools"], ["PC builder"]]} /><h1>PC builder</h1><p className="lead" style={{ marginTop: 8 }}>Choose the parts for a desktop computer. We check that they fit together, using the makers&apos; own specifications.</p></div>
      <div className="checkout">
        <Form action="/tools/pc-builder" scroll={false} noValidate className="panel form">
          {SLOTS.map((s) => {
            const pick = <Select name={s.key} label={s.label} required={"needed" in s} placeholder="None" defaultValue={build[s.key] ? one(s.key) : ""} options={parts.filter((p) => p.slot === s.key).map((p) => ({ value: p.slug, label: `${p.name}${p.best ? `, ${inr(p.best.price)}` : ", no price yet"}` }))} />;
            return "many" in s ? <div className="slot" key={s.key}>{pick}<Select name={`${s.key}_n`} label="How many" placeholder="1" defaultValue={amount(s.key) > 1 ? String(amount(s.key)) : ""} options={["2", "3", "4"]} /></div> : <div key={s.key}>{pick}</div>;
          })}
          <div><button className="btn">Check this computer</button></div>
        </Form>
        <aside className="panel summary stack"><h2>Your computer</h2>
          {chosen.length ? <>
            <ul className="list">{chosen.map((c) => <li key={c.key} className="between"><span><Link href={`/products/${c.p.slug}`}>{c.p.name}</Link>{c.n > 1 && ` × ${c.n}`}</span><b>{!c.p.best ? "No price yet" : !c.p.in_stock ? "Out of stock" : inr(c.p.best.price * c.n)}</b></li>)}</ul>
            <dl className="totals"><div className="grand"><dt>Total</dt><dd>{inr(total)}</dd></div></dl>
            <p className="hint">Delivery is added in your cart.{buyable.length < chosen.length && " Parts that cannot be bought now are not in the total."}</p>
            {buyable.length > 0 && <ActionForm action={addBuild} className="add">{buyable.map((c) => <Hidden key={c.key} item={`${c.p.best!.id}:${c.n}`} />)}<Submit>Add these parts to cart</Submit></ActionForm>}
            <p className="hint">Your choices are saved in this page&apos;s address. Copy it to share this computer or come back later.</p>
          </> : <p className="muted">Nothing chosen yet. Start with a processor and a motherboard.</p>}
        </aside>
      </div>
      {chosen.length > 0 && <section aria-live="polite" className="stack">
        <div className={`notice ${bad ? "bad" : open || !findings.length ? "warn" : "good"}`}>
          <h2>{bad ? "Some parts do not fit together" : !findings.length ? "Choose more parts to check the fit" : open ? "No problems found, but check the points marked below" : "These parts fit together"}</h2>
          {lacks.length > 0 && <p>Still missing: {lacks.join(", ")}.</p>}</div>
        {findings.length > 0 && <div className="scroll"><table><caption className="sr">Result for each check</caption><thead><tr><th scope="col">Check</th><th scope="col">Result</th><th scope="col">Why</th></tr></thead>
          <tbody>{findings.map((f) => <tr key={f.topic}><th scope="row">{f.topic}</th><td><span className={`pill ${TONE[f.verdict]}`}>{LABEL[f.verdict]}</span></td><td style={{ minWidth: 220 }}>{f.explanation}</td></tr>)}</tbody></table></div>}
        <p className="muted small">This does not cover the motherboard&apos;s software version, cable lengths or the size of the power supply. Look at the makers&apos; pages for those.</p>
      </section>}
    </div>
  );
}
