import type { Metadata } from "next";
import Link from "next/link";
import Form from "next/form";
import { asPublic, sql } from "@/server/db";
import { External, Tabs } from "@/components/ui";
import { count } from "@/lib/format";
import { KIND_TABS, KINDS } from "@/lib/resources";
import { searchTerms } from "@/lib/search-text.mjs";

export const metadata: Metadata = { title: "Technical resources", description: "Datasheets, application notes, guides and tutorials published by component manufacturers.", alternates: { canonical: "/resources" } };
type Row = { kind: string; title: string; url: string; publisher: string; description: string; slug: string | null; mpn: string | null; category: string | null };
export default async function Page({ searchParams }: { searchParams: Promise<{ kind?: string; q?: string }> }) {
  const { kind = "", q = "" } = await searchParams, terms = searchTerms(q.slice(0, 120));
  const all = await asPublic((db) => db.many<Row>(sql`
    SELECT DISTINCT ON (url, kind) * FROM (
      SELECT d.kind, d.title, d.url, d.publisher, '' AS description, p.slug, p.mpn, c.name AS category, 0 AS o FROM product_documents d JOIN products p ON p.id = d.product_id JOIN categories c ON c.id = p.category_id WHERE p.status = 'approved'
      UNION ALL SELECT r.kind, r.title, r.url, r.publisher, r.description, NULL, NULL, c.name, 1 FROM resources r LEFT JOIN categories c ON c.id = r.category_id) x ORDER BY url, kind, o`));
  const rows = all.filter((r) => (!kind || r.kind === kind) && terms.every((t) => `${r.title} ${r.publisher} ${r.description} ${r.mpn ?? ""} ${r.category ?? ""}`.toLowerCase().includes(t))).sort((a, b) => a.title.localeCompare(b.title));
  return (
    <div className="wrap page stack">
      <div><h1>Technical resources</h1><p className="lead" style={{ marginTop: 8 }}>Documents published by the manufacturers. Every link opens the publisher&apos;s own page or file.</p></div>
      <Form action="/resources" className="row" role="search">{kind && <input type="hidden" name="kind" value={kind} />}<label className="sr" htmlFor="rq">Search resources</label><input id="rq" name="q" type="search" defaultValue={q} placeholder="Part number, topic or manufacturer" style={{ maxWidth: 420 }} /><button className="btn blue">Search</button></Form>
      <Tabs base="/resources" param="kind" current={kind} items={KIND_TABS} />
      <p className="muted" aria-live="polite">{count(rows.length, "document")}</p>
      {rows.length ? <ul className="panel list">{rows.map((r) => <li key={r.url + r.kind}><External href={r.url}>{r.title}</External>{r.description && <p>{r.description}</p>}<p className="small muted">{KINDS[r.kind]} by {r.publisher}{r.category && `, ${r.category}`}{r.slug && <>. <Link href={`/products/${r.slug}`}>View {r.mpn}</Link></>}</p></li>)}</ul>
        : <div className="empty"><h2>No documents match</h2><p>Try a part number, or choose another section.</p><Link className="btn plain" href="/resources">Show everything</Link></div>}
    </div>
  );
}
