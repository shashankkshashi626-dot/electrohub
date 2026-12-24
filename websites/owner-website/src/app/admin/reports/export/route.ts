import { asActor } from "@/server/db";
import { periodOf, reportCsv, reportRows } from "@/server/reports";
import { getSession } from "@/server/session";
import { csvResponse } from "@/lib/csv";

export async function GET(req: Request) {
  const s = await getSession();
  if (s?.user.role !== "admin") return new Response("Not found", { status: 404 });
  const days = periodOf(new URL(req.url).searchParams.get("days") ?? undefined);
  return csvResponse(`electrohub-all-orders-${days}-days.csv`, reportCsv(await asActor({ role: "admin", userId: s.user.id }, (db) => reportRows(db, days))));
}
