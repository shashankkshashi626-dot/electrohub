import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { asPublic, sql } from "@/server/db";
import { RichText } from "./ui";
import { date } from "@/lib/format";

type Row = { title: string; body: string; is_draft: boolean; updated_at: string };
const load = (slug: string) => asPublic((db) => db.maybe<Row>(sql`SELECT title, body, is_draft, updated_at FROM content_pages WHERE slug = ${slug}`));
export async function contentMetadata(slug: string): Promise<Metadata> {
  const p = await load(slug);
  return p ? { title: p.title, alternates: { canonical: `/${slug}` }, robots: p.is_draft ? { index: false } : undefined } : {};
}
export async function ContentPage({ slug }: { slug: string }) {
  const p = await load(slug);
  if (!p) notFound();
  return <div className="wrap page stack narrow"><h1>{p.title}</h1>{p.is_draft && <div className="notice warn"><p><b>This policy is a draft.</b> The marketplace operator has not completed or published it yet.</p></div>}<RichText text={p.body} />{!p.is_draft && <p className="small muted">Last updated {date(p.updated_at)}</p>}</div>;
}
