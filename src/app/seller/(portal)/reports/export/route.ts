import { asActor } from "@/server/db";
import { periodOf, reportCsv, reportRows } from "@/server/reports";
import { actorFor, getSession } from "@/server/session";
import { csvResponse } from "@/lib/csv";

export async function GET(req: Request) {
  const s = await getSession();
  if (s?.seller?.status !== "approved") return new Response("Not found", { status: 404 });
  const days = periodOf(new URL(req.url).searchParams.get("days") ?? undefined), sellerId = s.seller.id;
  return csvResponse(`electrohub-orders-${days}-days.csv`, reportCsv(await asActor(actorFor(s), (db) => reportRows(db, days, sellerId))));
}
