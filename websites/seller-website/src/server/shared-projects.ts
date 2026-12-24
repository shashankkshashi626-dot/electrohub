import "server-only";
import { randomBytes } from "node:crypto";
import { type AuditActor, audit, notify } from "./audit";
import { LIVE_OFFER } from "./catalogue";
import { type Db, type Sql, sql } from "./db";
import { UserError } from "./errors";
import { slugify } from "@/lib/format";

export type SharedStatus = "pending" | "approved" | "rejected" | "removed";
export type SharedPart = { product_id: string; slug: string; name: string; mpn: string; manufacturer: string; quantity: number; listed: boolean };
export type SharedCard = { id: string; slug: string; title: string; summary: string; maker_name: string; image_key: string; parts: number };
/** The price is empty when the project cannot be bought right now, for example while its seller has no delivery method. */
export type ProjectCard = SharedCard & { price: number | null; available: number };
export type Shared = SharedCard & { project_id: string; user_id: string; description: string; status: SharedStatus; review_note: string | null; revision: number; submitted_at: string; reviewed_at: string | null; offer_id: string | null; price: number | null; stock: number | null };

const CARD = sql`s.id, s.slug, s.title, s.summary, s.maker_name, s.image_key, (SELECT count(*) FROM shared_project_parts x WHERE x.shared_id = s.id) AS parts`;
const FULL = sql`${CARD}, s.project_id, s.user_id, s.description, s.status, s.review_note, s.revision, s.submitted_at, s.reviewed_at, s.stock, f.id AS offer_id, coalesce(f.price_paise, s.price_paise) AS price`;
const SHARED = sql`shared_projects s LEFT JOIN seller_products f ON f.product_id = s.product_id`;

/** Like offers, projects are hidden while their seller is suspended. */
const PUBLIC = sql`s.status = 'approved' AND EXISTS (SELECT 1 FROM sellers v WHERE v.user_id = s.user_id AND v.status = 'approved')`;
export const approvedProjects = (db: Db) => db.many<ProjectCard>(sql`SELECT ${CARD}, o.price, coalesce(o.available, 0) AS available FROM shared_projects s LEFT JOIN products p ON p.id = s.product_id
  LEFT JOIN LATERAL (SELECT unit_price(sp, 1) AS price, inv.quantity - inv.reserved AS available FROM seller_products sp JOIN sellers s ON s.id = sp.seller_id JOIN inventory inv ON inv.seller_product_id = sp.id WHERE sp.product_id = p.id AND ${LIVE_OFFER}) o ON true
  WHERE ${PUBLIC} ORDER BY s.reviewed_at DESC LIMIT 200`);
export const approvedProject = (db: Db, slug: string) => db.maybe<Shared>(sql`SELECT ${FULL} FROM ${SHARED} WHERE s.slug = ${slug} AND ${PUBLIC}`);
export const sharedCopy = (db: Db, projectId: string, userId: string) => db.maybe<Shared>(sql`SELECT ${FULL} FROM ${SHARED} WHERE s.project_id = ${projectId} AND s.user_id = ${userId}`);
export const projectsByStatus = (db: Db, status: string) =>
  db.many<Shared & { email: string }>(sql`SELECT ${FULL}, u.email FROM ${SHARED} JOIN users u ON u.id = s.user_id WHERE s.status = ${status} ORDER BY s.submitted_at LIMIT 100`);

const partsWhere = (db: Db, where: Sql) => db.many<SharedPart & { shared_id: string }>(sql`
  SELECT x.shared_id, x.product_id, p.slug, p.name, p.mpn, m.name AS manufacturer, x.quantity, p.status = 'approved' AS listed
  FROM shared_project_parts x JOIN products p ON p.id = x.product_id JOIN manufacturers m ON m.id = p.manufacturer_id WHERE ${where} ORDER BY p.name`);
export const sharedParts = (db: Db, sharedId: string) => partsWhere(db, sql`x.shared_id = ${sharedId}`);
export const sharedPartsOf = (db: Db, ids: string[]) => partsWhere(db, sql`x.shared_id = ANY(${ids}::uuid[])`);

/** Price and stock are needed once. After approval the seller changes them on the listing, like any other product. */
export type ShareInput = { projectId: string; title: string; summary: string; description: string; makerName: string; price: number | null; stock: number | null };
/** Saves a public copy and sends it for approval. Sending changes takes the project offline until they are approved.
 *  Returns the photo that was replaced, if any. */
export async function shareProject(db: Db, userId: string, d: ShareInput, imageKey: string | null): Promise<string | null> {
  if (!(await db.run(sql`SELECT 1 FROM projects WHERE id = ${d.projectId} AND user_id = ${userId} FOR UPDATE`)).rowCount) throw new UserError("This project was not found.");
  if (!(await db.run(sql`SELECT 1 FROM bom_items WHERE project_id = ${d.projectId} LIMIT 1`)).rowCount) throw new UserError("Add at least one component before you share this project.");
  const old = await sharedCopy(db, d.projectId, userId), key = imageKey ?? old?.image_key;
  if (!key) throw new UserError("Add a photo of your project.", { photo: "Choose a photo." });
  if (!old?.offer_id && (!d.price || !d.stock)) throw new UserError("Set a price and how many you can sell.", { ...(!d.price && { price: "Enter a price." }), ...(!d.stock && { stock: "Enter how many you can sell." }) });
  const slug = `${slugify(d.title)}-${randomBytes(4).toString("hex")}`;
  const { id } = await db.one<{ id: string }>(sql`INSERT INTO shared_projects (project_id, user_id, slug, title, summary, description, maker_name, image_key, price_paise, stock)
    VALUES (${d.projectId}, ${userId}, ${slug}, ${d.title}, ${d.summary}, ${d.description}, ${d.makerName}, ${key}, ${d.price}, ${d.stock})
    ON CONFLICT (project_id) DO UPDATE SET title = EXCLUDED.title, summary = EXCLUDED.summary, description = EXCLUDED.description, maker_name = EXCLUDED.maker_name, image_key = EXCLUDED.image_key,
      price_paise = coalesce(EXCLUDED.price_paise, shared_projects.price_paise), stock = coalesce(EXCLUDED.stock, shared_projects.stock),
      status = 'pending', review_note = NULL, reviewed_at = NULL, submitted_at = now(), revision = shared_projects.revision + 1 RETURNING id`);
  await db.run(sql`DELETE FROM shared_project_parts WHERE shared_id = ${id}`);
  await db.run(sql`INSERT INTO shared_project_parts (shared_id, product_id, quantity) SELECT ${id}, product_id, LEAST(99999, sum(quantity)) FROM bom_items WHERE project_id = ${d.projectId} GROUP BY product_id`);
  return old && old.image_key !== key ? old.image_key : null;
}
/** Returns the photo of the copy that was removed. */
export const stopSharing = async (db: Db, userId: string, projectId: string) =>
  (await db.maybe<{ image_key: string }>(sql`DELETE FROM shared_projects WHERE project_id = ${projectId} AND user_id = ${userId} RETURNING image_key`))?.image_key ?? null;

/** Creates the product record and listing the first time, and copies the approved title, text and photo to it every time.
 *  A database trigger opens and closes the sale when the project's status changes. */
async function putOnSale(db: Db, id: string) {
  const s = await db.one<{ slug: string; title: string; summary: string; description: string; image_key: string; price: number | null; stock: number | null; product_id: string | null; seller_id: string | null }>(sql`
    SELECT s.slug, s.title, s.summary, s.description, s.image_key, s.price_paise AS price, s.stock, s.product_id, (SELECT v.id FROM sellers v WHERE v.user_id = s.user_id AND v.status = 'approved') AS seller_id FROM shared_projects s WHERE s.id = ${id}`);
  if (!s.seller_id) throw new UserError("This seller's account is not approved, so the project cannot go on sale.");
  let product = s.product_id;
  if (product) await db.run(sql`UPDATE products SET name = ${s.title}, short_description = ${s.summary}, description = ${s.description} WHERE id = ${product}`);
  else {
    if (!s.price || !s.stock) throw new UserError("This project has no price or stock. Reject it and ask the seller to add them.");
    product = (await db.one<{ id: string }>(sql`INSERT INTO products (kind, slug, name, mpn, manufacturer_id, category_id, short_description, description)
      SELECT 'project', ${s.slug}, ${s.title}, ${`PROJECT-${s.slug.slice(-8).toUpperCase()}`}, m.id, c.id, ${s.summary}, ${s.description} FROM manufacturers m, categories c WHERE m.slug = 'seller-project' AND c.slug = 'projects' RETURNING id`)).id;
    const offer = await db.one<{ id: string }>(sql`INSERT INTO seller_products (seller_id, product_id, price_paise, status) VALUES (${s.seller_id}, ${product}, ${s.price}, 'active') RETURNING id`);
    await db.run(sql`INSERT INTO inventory (seller_product_id, quantity) VALUES (${offer.id}, ${s.stock})`);
    await db.run(sql`UPDATE shared_projects SET product_id = ${product} WHERE id = ${id}`);
  }
  await db.run(sql`DELETE FROM product_images WHERE product_id = ${product}`);
  await db.run(sql`INSERT INTO product_images (product_id, url, alt, kind) VALUES (${product}, ${`/media/${s.image_key}`}, ${`Photo of ${s.title}`}, 'photo')`);
}

/** The revision is the one the administrator was looking at, so changes sent since then are never approved unseen. */
export async function reviewShared(db: Db, id: string, revision: number, to: "approved" | "rejected" | "removed", note: string | null, by: NonNullable<AuditActor>) {
  const s = await db.maybe<{ user_id: string; project_id: string; title: string; status: SharedStatus; revision: number }>(sql`SELECT user_id, project_id, title, status, revision FROM shared_projects WHERE id = ${id} FOR UPDATE`);
  if (!s) throw new UserError("This project is no longer shared.");
  if (s.revision !== revision) throw new UserError("The seller has changed this project since you opened it. Reload the page and review it again.");
  if (s.status !== (to === "removed" ? "approved" : "pending")) throw new UserError("This project has already been reviewed. Reload the page.");
  if (to !== "approved" && !note) throw new UserError("Give a reason. The seller will see it.", { note: "Give a reason." });
  if (to === "approved") await putOnSale(db, id);
  await db.run(sql`UPDATE shared_projects SET status = ${to}, review_note = ${to === "approved" ? null : note}, reviewed_at = now() WHERE id = ${id}`);
  await notify(db, s.user_id, { approved: `Your project is live: ${s.title}`, rejected: `Your project needs changes: ${s.title}`, removed: `Your project was taken down: ${s.title}` }[to], to === "approved" ? "Customers can now buy it on the Projects page." : note!, `/seller/projects/${s.project_id}`);
  await audit(db, by, `project.${to}`, "shared_project", id, { title: s.title, note });
}
