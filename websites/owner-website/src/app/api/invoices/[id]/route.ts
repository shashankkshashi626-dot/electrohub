import { z } from "zod";
import { asActor, sql } from "@/server/db";
import { actorFor, getSession } from "@/server/session";
import { getObject } from "@/server/storage";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, s = await getSession(), missing = new Response("Not found", { status: 404 });
  if (!s || !z.uuid().safeParse(id).success) return missing;
  const inv = await asActor(actorFor(s), (db) => db.maybe<{ storage_key: string; invoice_number: string }>(sql`SELECT storage_key, invoice_number FROM invoices WHERE id = ${id}`));
  const body = inv && (await getObject(inv.storage_key));
  if (!body) return missing;
  return new Response(new Uint8Array(body), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="invoice-${inv.invoice_number.replace(/[^\w-]/g, "-")}.pdf"`, "Cache-Control": "private, no-store" } });
}
