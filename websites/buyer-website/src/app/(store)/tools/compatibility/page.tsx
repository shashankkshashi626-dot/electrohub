import type { Metadata } from "next";
import Link from "next/link";
import Form from "next/form";
import { asPublic } from "@/server/db";
import { partFor, productOptions } from "@/server/catalogue";
import { checkCompatibility, VERDICT_LABEL } from "@/lib/compat";
import { Select } from "@/components/form";
import { Crumbs } from "@/components/ui";

const TONE = { compatible: "good", incompatible: "bad", verify: "warn", insufficient: "" } as const;
export const metadata: Metadata = { title: "Compatibility checker", description: "Check whether two electronic components can be connected directly.", alternates: { canonical: "/tools/compatibility" } };
export default async function Page({ searchParams }: { searchParams: Promise<{ a?: string; b?: string }> }) {
  const { a, b } = await searchParams;
  const options = (await productOptions()).map((p) => ({ value: p.slug, label: p.name.includes(p.mpn) ? p.name : `${p.name} (${p.mpn})` }));
  const title = (slug?: string) => options.find((o) => o.value === slug)?.label ?? slug;
  const same = !!a && a === b;
  const pair = a && b && !same ? await asPublic(async (db) => [await partFor(db, a), await partFor(db, b)] as const) : null;
  const report = pair?.[0] && pair[1] ? checkCompatibility(pair[0], pair[1]) : null;
  return (
    <div className="wrap page stack">
      <div><Crumbs items={[["Home", "/"], ["Engineering tools", "/tools"], ["Compatibility checker"]]} /><h1>Compatibility checker</h1><p className="lead" style={{ marginTop: 8 }}>Choose two parts to see whether they can be wired together directly. Results use documented values only.</p></div>
      <Form action="/tools/compatibility" className="panel form"><div className="cols"><Select name="a" label="First part" options={options} defaultValue={a} /><Select name="b" label="Second part" options={options} defaultValue={b} /></div><div><button className="btn">Check compatibility</button></div></Form>
      {same && <p className="notice warn">Choose two different parts.</p>}
      {pair && !report && <p className="notice warn">One of these parts is no longer listed. Choose another.</p>}
      {report && pair && (
        <section aria-live="polite" className="stack">
          <div className={`notice ${TONE[report.overall]}`}><h2>{VERDICT_LABEL[report.overall]}</h2><p><Link href={`/products/${pair[0]!.slug}`}>{title(a)}</Link> with <Link href={`/products/${pair[1]!.slug}`}>{title(b)}</Link></p></div>
          <div className="scroll"><table><caption className="sr">Result for each check</caption><thead><tr><th scope="col">Check</th><th scope="col">Result</th><th scope="col">Why</th></tr></thead>
            <tbody>{report.findings.map((f) => <tr key={f.topic}><th scope="row">{f.topic}</th><td><span className={`pill ${TONE[f.verdict]}`} style={{ whiteSpace: "normal" }}>{VERDICT_LABEL[f.verdict]}</span></td><td style={{ minWidth: 220 }}>{f.explanation}</td></tr>)}</tbody></table></div>
          <p className="muted small">This check does not cover pull-up resistors, bus speed, timing or drive strength. Confirm those in both datasheets.</p>
        </section>)}
    </div>
  );
}
