import "server-only";
import { revalidatePath } from "next/cache";
import { asActor, type Db } from "./db";
import { requireAdmin } from "./session";

/** Reads for admin pages. The role check always runs before any query. */
export async function adminDb<T>(fn: (db: Db) => Promise<T>): Promise<T> {
  const { user } = await requireAdmin();
  return asActor({ role: "admin", userId: user.id }, fn);
}
/** Every administrative change starts here, so none can skip the role check. */
export async function adminChange<T>(fn: (db: Db, by: { id: string; email: string }) => Promise<T>): Promise<T> {
  const { user } = await requireAdmin(), by = { id: user.id, email: user.email };
  const out = await asActor({ role: "admin", userId: user.id }, (db) => fn(db, by));
  revalidatePath("/", "layout");
  return out;
}
