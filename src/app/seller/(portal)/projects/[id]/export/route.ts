import { z } from "zod";
import { asActor } from "@/server/db";
import { projectDetail } from "@/server/projects";
import { currentActor, getSession } from "@/server/session";
import { csvResponse } from "@/lib/csv";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, session = await getSession();
  if (session?.seller?.status !== "approved" || !z.uuid().safeParse(id).success) return new Response("Not found", { status: 404 });
  const p = await asActor(await currentActor(), (db) => projectDetail(db, id, session.user.id));
  if (!p) return new Response("Not found", { status: 404 });
  return csvResponse(`${p.name}-bom.csv`, [
    ["Group", "Reference designators", "Quantity", "Manufacturer", "Part number", "Description", "Datasheet", "Lowest unit price (INR)", "Line cost (INR)", "Notes"],
    ...p.items.map((i) => [i.group_name, i.designators, i.quantity, i.manufacturer, i.mpn, i.name, i.datasheet, i.price === null ? "" : i.price / 100, i.price === null ? "" : (i.price * i.quantity) / 100, i.notes]),
  ]);
}
