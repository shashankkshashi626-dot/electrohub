"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { type FormState, run } from "@/server/action";
import { asActor } from "@/server/db";
import { limit } from "@/server/rate-limit";
import { currentActor, requireSeller } from "@/server/session";
import { shareProject, stopSharing } from "@/server/shared-projects";
import { deleteObject, isUpload, saveProductImage } from "@/server/storage";
import { checked, id, optionalRupees, text, whole } from "@/lib/schemas";

const refresh = () => revalidatePath("/", "layout");
const discard = async (key: string | null) => { if (key) await deleteObject(key).catch((e: Error) => console.error("A project photo could not be deleted:", e.message)); };

export async function submitShared(_: FormState, fd: FormData) {
  const schema = z.object({
    projectId: id, title: text("a title", 90, 4), summary: text("a short summary", 180, 10), description: text("the description", 6000, 40), makerName: text("the name to show", 60, 2),
    price: optionalRupees, stock: z.preprocess((v) => (v === "" || v === undefined ? null : v), whole(1, 100_000).nullable()),
    own: checked.refine((v) => v, "Confirm that the project and photo are yours to sell."),
  });
  return run(fd, schema, async (d) => {
    const { user } = await requireSeller();
    await limit("share-project", 20, 3600, user.id);
    const photo = fd.get("photo"), key = isUpload(photo) ? await saveProductImage(photo) : null;
    let replaced: string | null;
    try { replaced = await asActor(await currentActor(), (db) => shareProject(db, user.id, d, key)); }
    catch (e) { await discard(key); throw e; }
    await discard(replaced);
    refresh();
    return "Sent for approval. You will get a notification when it has been reviewed.";
  });
}
export async function withdrawShared(_: FormState, fd: FormData) {
  return run(fd, z.object({ projectId: id }), async (d) => {
    const { user } = await requireSeller();
    await discard(await asActor(await currentActor(), (db) => stopSharing(db, user.id, d.projectId)));
    refresh();
    return "This project is no longer for sale.";
  });
}
