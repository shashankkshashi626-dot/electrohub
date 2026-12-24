import { z } from "zod";
import { audit } from "@/server/audit";
import { asActor, sql } from "@/server/db";
import { actorFor, getSession } from "@/server/session";
import { getObject, mimeFor } from "@/server/storage";

/** Row-level security returns the document only to its own seller or an administrator. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, s = await getSession(), missing = new Response("Not found", { status: 404 });
  if (!s || !z.uuid().safeParse(id).success) return missing;
  const doc = await asActor(actorFor(s), async (db) => {
    const d = await db.maybe<{ storage_key: string; file_name: string }>(sql`SELECT storage_key, file_name FROM seller_documents WHERE id = ${id}`);
    if (d && s.user.role === "admin") await audit(db, { id: s.user.id, email: s.user.email }, "document.opened", "seller_document", id);
    return d;
  });
  const body = doc && (await getObject(doc.storage_key));
  if (!body) return missing;
  return new Response(new Uint8Array(body), { headers: { "Content-Type": mimeFor(doc.storage_key), "Content-Disposition": `attachment; filename="${doc.file_name.replace(/[^\w. ()-]/g, "_")}"`, "Cache-Control": "private, no-store" } });
}
