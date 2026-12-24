"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { type FormState, run } from "@/server/action";
import { audit } from "@/server/audit";
import { type Db } from "@/server/db";
import { UserError } from "@/server/errors";
import { changeOffer, endBulk, endDeal, setBulk, setDeal } from "@/server/offers";
import { currentActor, requireSeller } from "@/server/session";
import { date } from "@/lib/format";
import { id, rupees, whole } from "@/lib/schemas";

const price = rupees.refine((n) => n > 0, "Enter a price above zero.");
const listing = z.uuid("Choose a product.");
async function change(offerId: string, action: string, detail: Record<string, unknown>, fn: (db: Db, sellerId: string) => Promise<void>) {
  const s = await requireSeller();
  await changeOffer(await currentActor(), offerId, async (db) => {
    await fn(db, s.seller.id);
    await audit(db, { id: s.user.id, email: s.user.email }, action, "seller_product", offerId, detail);
  });
  revalidatePath("/", "layout");
}

export async function startDeal(_: FormState, fd: FormData) {
  return run(fd, z.object({ offerId: listing, price, ends: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose an end date.") }), async (d) => {
    // The offer runs until the end of the chosen day in India.
    const ends = new Date(`${d.ends}T23:59:59+05:30`);
    if (Number.isNaN(ends.getTime())) throw new UserError("Choose an end date.", { ends: "Choose an end date." });
    await change(d.offerId, "offer.started", { price: d.price, ends }, (db, seller) => setDeal(db, seller, d.offerId, d.price, ends));
    return `Your offer is live until the end of ${date(ends)}.`;
  });
}
export async function stopDeal(_: FormState, fd: FormData) {
  return run(fd, z.object({ offerId: id }), (d) => change(d.offerId, "offer.ended", {}, (db, seller) => endDeal(db, seller, d.offerId)));
}
export async function startBulk(_: FormState, fd: FormData) {
  return run(fd, z.object({ offerId: listing, min: whole(2, 9999), price }), async (d) => {
    await change(d.offerId, "bulk_price.set", { min: d.min, price: d.price }, (db, seller) => setBulk(db, seller, d.offerId, d.min, d.price));
    return `Customers who buy ${d.min} or more now pay the lower price.`;
  });
}
export async function stopBulk(_: FormState, fd: FormData) {
  return run(fd, z.object({ offerId: id }), (d) => change(d.offerId, "bulk_price.removed", {}, (db, seller) => endBulk(db, seller, d.offerId)));
}
