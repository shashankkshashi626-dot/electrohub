import Link from "next/link";
import { asActor, sql } from "@/server/db";
import { currentActor, requireSeller } from "@/server/session";
import { createProject } from "@/actions/projects";
import { ActionForm, Area, Field, Submit } from "@/components/form";
import { Pill, Table } from "@/components/ui";
import { date } from "@/lib/format";
import { siteLink } from "@/lib/sites";

export const metadata = { title: "Projects" };
export default async function Page() {
  const { user } = await requireSeller();
  const rows = await asActor(await currentActor(), (db) => db.many<{ id: string; name: string; updated_at: string; n: number; shared: string | null }>(sql`SELECT p.id, p.name, p.updated_at, count(b.id) AS n, (SELECT s.status FROM shared_projects s WHERE s.project_id = p.id) AS shared FROM projects p LEFT JOIN bom_items b ON b.project_id = p.id WHERE p.user_id = ${user.id} GROUP BY p.id ORDER BY p.updated_at DESC`));
  return (
    <><div><h1>Projects</h1><p className="muted" style={{ marginTop: 6 }}>Create a project, list its parts and sell it on the shop&apos;s <Link href={siteLink("/projects")}>Projects page</Link>, where customers buy it as one item. Only you can see a project until it is approved.</p></div>
      <div className="checkout">
        <Table caption="Your projects" head={["Project", ["Components", "num"], "Sale", "Last changed"]} empty="No projects yet. Create one to start a bill of materials." rows={rows.map((r) => ({ key: r.id, cells: [<Link key="l" href={`/seller/projects/${r.id}`}>{r.name}</Link>, r.n, r.shared === "approved" ? <span key="s" className="pill good">On sale</span> : r.shared ? <Pill key="s" status={r.shared} /> : "Private", date(r.updated_at)] }))} />
        <div className="panel"><h2>New project</h2><ActionForm action={createProject}><Field name="name" label="Project name" maxLength={120} placeholder="Weather station" /><Area name="notes" label="Notes" required={false} rows={3} /><Submit>Create project</Submit></ActionForm></div>
      </div></>
  );
}
