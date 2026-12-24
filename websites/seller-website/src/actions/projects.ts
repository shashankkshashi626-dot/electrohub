"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { type FormState, run } from "@/server/action";
import { asActor, type Db, sql } from "@/server/db";
import { UserError } from "@/server/errors";
import { currentActor, requireSeller } from "@/server/session";
import { deleteObject } from "@/server/storage";
import { id, text, whole } from "@/lib/schemas";

const free = (max: number) => z.string().trim().max(max, `Keep this under ${max} characters.`).default("");
async function withProject(projectId: string, fn: (db: Db) => Promise<unknown>) {
  const { user } = await requireSeller();
  await asActor(await currentActor(), async (db) => {
    if (!(await db.run(sql`UPDATE projects SET updated_at = now() WHERE id = ${projectId} AND user_id = ${user.id}`)).rowCount) throw new UserError("This project was not found.");
    await fn(db);
  });
  revalidatePath("/seller/projects", "layout");
}
export async function createProject(_: FormState, fd: FormData) {
  return run(fd, z.object({ name: text("a project name", 120), notes: free(2000) }), async (d) => {
    const { user } = await requireSeller();
    const p = await asActor(await currentActor(), (db) => db.one<{ id: string }>(sql`INSERT INTO projects (user_id, name, notes) VALUES (${user.id}, ${d.name}, ${d.notes}) RETURNING id`));
    redirect(`/seller/projects/${p.id}`);
  });
}
export async function saveProject(_: FormState, fd: FormData) {
  return run(fd, z.object({ projectId: id, name: text("a project name", 120), notes: free(2000) }), async (d) => {
    await withProject(d.projectId, (db) => db.run(sql`UPDATE projects SET name = ${d.name}, notes = ${d.notes} WHERE id = ${d.projectId}`));
    return "Project saved.";
  });
}
export async function deleteProject(_: FormState, fd: FormData) {
  return run(fd, z.object({ projectId: id }), async (d) => {
    let photo: string | null = null;
    await withProject(d.projectId, async (db) => {
      photo = (await db.maybe<{ image_key: string }>(sql`SELECT image_key FROM shared_projects WHERE project_id = ${d.projectId}`))?.image_key ?? null;
      await db.run(sql`DELETE FROM projects WHERE id = ${d.projectId}`);
    });
    if (photo) await deleteObject(photo).catch((e: Error) => console.error("A project photo could not be deleted:", e.message));
    redirect("/seller/projects");
  });
}
export async function addBomItem(_: FormState, fd: FormData) {
  return run(fd, z.object({ projectId: id, productId: z.uuid("Choose a component."), quantity: whole(1, 99999), group: free(60), designators: free(200), notes: free(500) }), async (d) => {
    await withProject(d.projectId, (db) => db.run(sql`INSERT INTO bom_items (project_id, product_id, quantity, group_name, designators, notes) SELECT ${d.projectId}, id, ${d.quantity}, ${d.group || "Ungrouped"}, ${d.designators}, ${d.notes} FROM products WHERE id = ${d.productId} AND status = 'approved' AND kind = 'part'
      ON CONFLICT (project_id, product_id, group_name) DO UPDATE SET quantity = LEAST(99999, bom_items.quantity + EXCLUDED.quantity)`));
    return "Component added.";
  });
}
export async function updateBomItem(_: FormState, fd: FormData) {
  return run(fd, z.object({ projectId: id, itemId: id, quantity: whole(1, 99999), group: free(60), designators: free(200), notes: free(500) }), async (d) => {
    await withProject(d.projectId, async (db) => {
      if ((await db.run(sql`SELECT 1 FROM bom_items a JOIN bom_items b ON b.project_id = a.project_id AND b.product_id = a.product_id AND b.id <> a.id WHERE a.id = ${d.itemId} AND b.group_name = ${d.group || "Ungrouped"}`)).rowCount)
        throw new UserError("That group already has this component. Change its quantity there instead.");
      await db.run(sql`UPDATE bom_items SET quantity = ${d.quantity}, group_name = ${d.group || "Ungrouped"}, designators = ${d.designators}, notes = ${d.notes} WHERE id = ${d.itemId} AND project_id = ${d.projectId}`);
    });
    return "Saved.";
  });
}
export async function removeBomItem(_: FormState, fd: FormData) {
  return run(fd, z.object({ projectId: id, itemId: id }), (d) => withProject(d.projectId, (db) => db.run(sql`DELETE FROM bom_items WHERE id = ${d.itemId} AND project_id = ${d.projectId}`)));
}
