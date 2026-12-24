import { asPublic, sql } from "@/server/db";
export const dynamic = "force-dynamic";
export async function GET() {
  try { await asPublic((db) => db.one(sql`SELECT 1 AS ok`)); return Response.json({ status: "ok" }); }
  catch { return Response.json({ status: "database unavailable" }, { status: 503 }); }
}
