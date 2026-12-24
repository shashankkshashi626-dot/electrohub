import Link from "next/link";
import { adminDb } from "@/server/admin-db";
import { sql } from "@/server/db";
import { addResource, deleteResource, resolveMessage, savePage, toggleReview } from "@/actions/admin";
import { ActionForm, Area, Check, Field, Hidden, Select, Submit } from "@/components/form";
import { External, Tabs } from "@/components/ui";
import { dateTime } from "@/lib/format";
import { KINDS } from "@/lib/resources";
import { siteLink } from "@/lib/sites";

export const metadata = { title: "Content" };
export default async function Page({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab = "" } = await searchParams;
  const d = await adminDb(async (db) => ({
    pages: tab ? [] : await db.many<{ slug: string; title: string; body: string; is_draft: boolean }>(sql`SELECT * FROM content_pages ORDER BY slug`),
    resources: tab === "resources" ? await db.many<{ id: string; title: string; url: string; kind: string; publisher: string }>(sql`SELECT * FROM resources ORDER BY title`) : [],
    cats: tab === "resources" ? await db.many<{ value: string; label: string }>(sql`SELECT id AS value, name AS label FROM categories ORDER BY sort`) : [],
    messages: tab === "messages" ? await db.many<{ id: string; name: string; email: string; topic: string; message: string; resolved_at: string | null; created_at: string }>(sql`SELECT * FROM contact_messages ORDER BY resolved_at NULLS FIRST, created_at DESC LIMIT 200`) : [],
    reviews: tab === "reviews" ? await db.many<{ id: string; rating: number; body: string; author_name: string; hidden: boolean; name: string; slug: string }>(sql`SELECT r.*, p.name, p.slug FROM reviews r JOIN products p ON p.id = r.product_id ORDER BY r.created_at DESC LIMIT 200`) : [] }));
  return <><h1>Content</h1><Tabs base="/admin/content" param="tab" current={tab} items={[["", "Pages"], ["resources", "Technical resources"], ["messages", "Messages"], ["reviews", "Reviews"]]} />
    {!tab && <><p className="muted">Start a line with ## for a heading or a hyphen for a list item. Leave a blank line between paragraphs.</p><ul className="panel list">{d.pages.map((p) => <li key={p.slug}><details><summary><b>{p.title}</b> {p.is_draft ? <span className="pill warn">Draft</span> : <span className="pill good">Published</span>}</summary><div style={{ marginTop: 14 }}><ActionForm action={savePage}><Hidden slug={p.slug} /><Field name="title" label="Title" defaultValue={p.title} /><Area name="body" label="Text" rows={18} defaultValue={p.body} /><Check name="published" label="Published and approved by the business" defaultChecked={!p.is_draft} /><div className="row"><Submit tone="blue">Save page</Submit><Link href={siteLink(`/${p.slug}`)}>View page</Link></div></ActionForm></div></details></li>)}</ul></>}
    {tab === "resources" && <><section className="panel"><h2>Add a resource</h2><ActionForm action={addResource} resetOnSuccess><div className="cols"><Field name="title" label="Title" /><Field name="url" label="Link" type="url" placeholder="https://" /><Select name="kind" label="Section" options={Object.entries(KINDS).map(([value, label]) => ({ value, label }))} /><Field name="publisher" label="Publisher" /><Select name="categoryId" label="Category" required={false} options={d.cats} placeholder="No category" /><Field name="description" label="Description" required={false} /></div><div><Submit>Add resource</Submit></div></ActionForm></section>
      <p className="muted small">Documents attached to a product appear in the library automatically and are edited on the product.</p><ul className="panel list">{d.resources.map((r) => <li key={r.id} className="between"><div><External href={r.url}>{r.title}</External><p className="small muted">{KINDS[r.kind]} by {r.publisher}</p></div><ActionForm action={deleteResource} className="inline" confirm="Delete this resource?"><Hidden id={r.id} /><Submit tone="link">Delete</Submit></ActionForm></li>)}</ul></>}
    {tab === "messages" && (d.messages.length ? <ul className="panel list">{d.messages.map((m) => <li key={m.id}><div className="between"><b>{m.topic}</b><ActionForm action={resolveMessage} className="inline"><Hidden id={m.id} /><Submit tone="link">{m.resolved_at ? "Reopen" : "Mark as resolved"}</Submit></ActionForm></div><p className="small muted">{m.name}, <a href={`mailto:${m.email}`}>{m.email}</a>, {dateTime(m.created_at)}{m.resolved_at && ". Resolved"}</p><p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{m.message}</p></li>)}</ul> : <div className="empty"><p>No messages. Contact form entries appear here.</p></div>)}
    {tab === "reviews" && (d.reviews.length ? <ul className="panel list">{d.reviews.map((r) => <li key={r.id}><div className="between"><Link href={siteLink(`/products/${r.slug}`)}>{r.name}</Link><ActionForm action={toggleReview} className="inline"><Hidden id={r.id} /><Submit tone="link">{r.hidden ? "Show" : "Hide"}</Submit></ActionForm></div><p>{r.rating} out of 5 by {r.author_name}{r.hidden && ". Hidden"}</p><p>{r.body}</p></li>)}</ul> : <div className="empty"><p>No reviews. Buyers can review items after delivery.</p></div>)}</>;
}
