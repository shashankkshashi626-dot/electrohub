"use server";
import { z } from "zod";
import { type FormState, run } from "@/server/action";
import { adminChange } from "@/server/admin-db";
import { audit } from "@/server/audit";
import { sql } from "@/server/db";
import { UserError } from "@/server/errors";
import { requireAdmin } from "@/server/session";
import { readSettings, type Settings, writeSettings } from "@/server/settings";
import { deleteObject, isUpload, saveProductImage } from "@/server/storage";
import { checked, id, many, text, whole } from "@/lib/schemas";
import { changeLayout, MENU, MOVES, SECTION_KEYS } from "@/lib/storefront";

/** Saves what fn returns. One change at a time, so two quick clicks never undo each other. */
const change = (action: string, fn: (now: Settings) => Partial<Settings>) => adminChange(async (db, by) => {
  await db.run(sql`SELECT pg_advisory_xact_lock(hashtext('storefront'))`);
  const now = await readSettings(db), patch = fn(now);
  await writeSettings(db, patch);
  await audit(db, by, action, "settings", null, patch);
  return now;
});
const discard = async (key: string) => { if (key) await deleteObject(key).catch((e: Error) => console.error("A banner photo could not be deleted:", e.message)); };

export async function saveOrdering(_: FormState, fd: FormData) {
  return run(fd, z.object({ open: checked, message: text("the message for customers", 200) }), async (d) => {
    await change("shop.ordering", () => ({ ordersOpen: d.open, closedMessage: d.message }));
    return d.open ? "Saved. The shop takes new orders." : "Saved. New orders are paused.";
  });
}
export async function saveBanner(_: FormState, fd: FormData) {
  const photo = fd.get("photo");
  fd.delete("photo");
  return run(fd, z.object({ title: text("a heading", 70), lead: text("the text", 220) }), async (d) => {
    await requireAdmin();
    const key = isUpload(photo) ? await saveProductImage(photo) : null;
    try {
      const old = await change("shop.banner", () => ({ heroTitle: d.title, heroText: d.lead, ...(key && { heroImage: key }) }));
      if (key) await discard(old.heroImage);
    } catch (e) { if (key) await discard(key); throw e; }
    return "Banner saved.";
  });
}
export async function removeBannerPhoto(_: FormState, fd: FormData) {
  return run(fd, z.object({}), async () => { await discard((await change("shop.banner_photo_removed", () => ({ heroImage: "" }))).heroImage); return "The original photo is back."; });
}
export async function moveSection(_: FormState, fd: FormData) {
  return run(fd, z.object({ key: z.enum(SECTION_KEYS), to: z.enum(MOVES) }), async (d) => { await change("shop.section", (now) => ({ homeSections: changeLayout(now.homeSections, d.key, d.to) })); });
}
export async function toggleHomeOffer(_: FormState, fd: FormData) {
  return run(fd, z.object({ id, show: checked }), async (d) => {
    await change("shop.home_offer", (now) => { const rest = now.hiddenOffers.filter((x) => x !== d.id); return { hiddenOffers: d.show ? rest : [...rest, d.id].slice(-500) }; });
  });
}
export async function saveFeaturedCount(_: FormState, fd: FormData) {
  return run(fd, z.object({ count: whole(1, 20) }), async (d) => { await change("shop.featured_count", () => ({ featuredCount: d.count })); return "Saved."; });
}
export async function addFeatured(_: FormState, fd: FormData) {
  return run(fd, z.object({ id: z.uuid("Choose a product.") }), async (d) => {
    await adminChange(async (db, by) => {
      if (!(await db.run(sql`UPDATE products SET featured = true WHERE id = ${d.id} AND status = 'approved' AND kind = 'part'`)).rowCount) throw new UserError("Only approved products can be featured.");
      await audit(db, by, "product.featured", "product", d.id);
    });
    return "Added to featured products.";
  });
}
export async function saveMenu(_: FormState, fd: FormData) {
  return run(fd, z.object({ announcement: z.string().trim().max(120, "Keep this under 120 characters.").default(""), link: many }), async (d) => {
    await change("shop.menu", () => ({ announcement: d.announcement, hiddenLinks: MENU.map(([href]) => href as string).filter((href) => href !== "/" && !d.link.includes(href)) }));
    return "Menu saved.";
  });
}
