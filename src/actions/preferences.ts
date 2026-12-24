"use server";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { type FormState, run } from "@/server/action";
import { env } from "@/server/env";
import { UserError } from "@/server/errors";
import { asActor, asPublic, sql } from "@/server/db";
import { currentActor, requireUser } from "@/server/session";
import { cardsByIds } from "@/server/catalogue";
import { id, text } from "@/lib/schemas";

const keep = () => ({ httpOnly: true, sameSite: "lax" as const, secure: env.secureCookies, path: "/", maxAge: 365 * 86400 });

export async function setTheme(mode: string) {
  if (!["light", "dark", "system"].includes(mode)) return;
  (await cookies()).set("eh_theme", mode, keep());
}
export async function readCompare(): Promise<string[]> {
  return ((await cookies()).get("eh_compare")?.value ?? "").split(".").filter((x) => z.uuid().safeParse(x).success).slice(0, 4);
}
const writeCompare = async (ids: string[]) => (await cookies()).set("eh_compare", ids.join("."), keep());
export async function toggleCompare(_: FormState, fd: FormData) {
  return run(fd, z.object({ productId: id }), async ({ productId }) => {
    const ids = await readCompare();
    if (ids.includes(productId)) await writeCompare(ids.filter((x) => x !== productId));
    else {
      if (ids.length >= 4) throw new UserError("You can compare up to four products. Remove one first.");
      if (!(await asPublic((db) => cardsByIds(db, [productId]))).length) throw new UserError("This product is no longer listed.");
      await writeCompare([...ids, productId]);
    }
    revalidatePath("/", "layout");
  });
}
export async function clearCompare() { await writeCompare([]); revalidatePath("/", "layout"); }
export async function saveComparison(_: FormState, fd: FormData) {
  return run(fd, z.object({ name: text("a name", 80) }), async ({ name }) => {
    const { user } = await requireUser(), ids = await readCompare();
    if (ids.length < 2) throw new UserError("Add at least two products before saving.");
    await asActor(await currentActor(), (db) => db.run(sql`INSERT INTO comparison_lists (user_id, name, product_ids) VALUES (${user.id}, ${name}, ${ids}::uuid[])`));
    revalidatePath("/compare");
    return "Comparison saved to your account.";
  });
}
export async function openComparison(fd: FormData) {
  const listId = id.parse(fd.get("id"));
  await requireUser();
  const row = await asActor(await currentActor(), (db) => db.maybe<{ product_ids: string[] }>(sql`SELECT product_ids::text[] AS product_ids FROM comparison_lists WHERE id = ${listId}`));
  if (row) await writeCompare(row.product_ids);
  revalidatePath("/", "layout");
}
export async function deleteComparison(fd: FormData) {
  const listId = id.parse(fd.get("id"));
  await requireUser();
  await asActor(await currentActor(), (db) => db.run(sql`DELETE FROM comparison_lists WHERE id = ${listId}`));
  revalidatePath("/compare");
}
