import "server-only";
import { z } from "zod";
import { slugify } from "@/lib/format";
import { httpsUrl, id, optionalUrl, text } from "@/lib/schemas";
import { audit, type AuditActor, notify } from "./audit";
import { refreshSearchText } from "./catalogue";
import { type Db, sql } from "./db";
import { UserError } from "./errors";
import { isUpload, saveProductImage } from "./storage";

export const SPEC_ROWS = 24, DOC_ROWS = 6;
export const productSchema = z.object({
  name: text("a product name", 160, 4), mpn: text("the model number", 80), manufacturer: text("the manufacturer", 100), categoryId: z.uuid("Choose a category."),
  shortDescription: text("a short description", 240, 10), description: text("a description", 6000, 20), keywords: z.string().trim().max(300).default(""), manufacturerUrl: optionalUrl,
}).loose();
export type ProductInput = z.output<typeof productSchema>;
type SpecInput = { key: string; text: string; min: number | null; max: number | null; url: string | null; type: "manufacturer" | "distributor" | "seller" };

/** Reads numbered specification and document rows, reporting problems against the exact field. */
export function readRows(raw: Record<string, unknown>, byAdmin: boolean) {
  const errors: Record<string, string> = {}, specs: SpecInput[] = [], docs: { kind: string; title: string; url: string }[] = [];
  const get = (k: string) => (typeof raw[k] === "string" ? (raw[k] as string).trim() : "");
  const num = (field: string) => { const v = get(field); if (!v) return null; const n = Number(v); if (!Number.isFinite(n)) { errors[field] = "Enter a number."; return null; } return n; };
  const url = (field: string) => { const v = get(field); if (!v) return null; const r = httpsUrl.safeParse(v); if (!r.success) { errors[field] = r.error.issues[0].message; return null; } return r.data; };
  for (let i = 0; i < SPEC_ROWS; i++) {
    const key = get(`spec_key.${i}`), value = get(`spec_text.${i}`);
    if (!key && !value) continue;
    if (!key) { errors[`spec_key.${i}`] = "Choose a specification."; continue; }
    if (!value) { errors[`spec_text.${i}`] = "Enter a value."; continue; }
    if (specs.some((s) => s.key === key)) { errors[`spec_key.${i}`] = "This specification is already listed."; continue; }
    const min = num(`spec_min.${i}`), max = num(`spec_max.${i}`), type = get(`spec_type.${i}`), link = url(`spec_url.${i}`);
    if (min !== null && max !== null && min > max) errors[`spec_min.${i}`] = "The minimum is larger than the maximum.";
    const kind = byAdmin && (type === "manufacturer" || type === "distributor") ? type : "seller";
    if (kind !== "seller" && !link) errors[`spec_url.${i}`] = "Add the source page for a verified value.";
    specs.push({ key, text: value.slice(0, 300), min, max, url: link, type: kind });
  }
  for (let i = 0; i < DOC_ROWS; i++) {
    const title = get(`doc_title.${i}`), link = url(`doc_url.${i}`), kind = get(`doc_kind.${i}`) || "datasheet";
    if (!title && !get(`doc_url.${i}`)) continue;
    if (!title) errors[`doc_title.${i}`] = "Enter a title.";
    if (!get(`doc_url.${i}`)) errors[`doc_url.${i}`] = "Enter the document address.";
    if (title && link) docs.push({ kind, title: title.slice(0, 160), url: link });
  }
  if (Object.keys(errors).length) throw new UserError("Check the highlighted fields.", errors);
  return { specs, docs };
}

export async function writeProduct(db: Db, input: ProductInput, opts: { productId?: string; sellerId?: string; status: string; by: AuditActor; byAdmin: boolean; imageKeys: string[] }) {
  const { specs, docs } = readRows(input, opts.byAdmin);
  const m = await db.one<{ id: string; name: string }>(sql`INSERT INTO manufacturers (slug, name) VALUES (${slugify(input.manufacturer)}, ${input.manufacturer}) ON CONFLICT (slug) DO UPDATE SET slug = EXCLUDED.slug RETURNING id, name`);
  if (!(await db.maybe(sql`SELECT 1 FROM categories WHERE id = ${input.categoryId}`))) throw new UserError("Choose a category.", { categoryId: "Choose a category." });
  const clash = await db.maybe<{ id: string; status: string }>(sql`SELECT id, status FROM products WHERE manufacturer_id = ${m.id} AND lower(mpn) = lower(${input.mpn}) AND status <> 'removed' AND id IS DISTINCT FROM ${opts.productId ?? null}::uuid`);
  if (clash) throw new UserError(clash.status === "approved" ? "This part is already in the catalogue. Choose it from the list and add your offer." : "This part has already been submitted and is waiting for review.", { mpn: "This model number already exists for this manufacturer." });
  let productId = opts.productId;
  if (productId) {
    await db.run(sql`UPDATE products SET name = ${input.name}, mpn = ${input.mpn}, manufacturer_id = ${m.id}, category_id = ${input.categoryId}, short_description = ${input.shortDescription}, description = ${input.description}, keywords = ${input.keywords}, manufacturer_url = ${input.manufacturerUrl}, status = ${opts.status}, review_note = CASE WHEN ${opts.status} = 'pending' THEN NULL ELSE review_note END WHERE id = ${productId}`);
    await db.run(sql`DELETE FROM product_specifications WHERE product_id = ${productId}`);
    await db.run(sql`DELETE FROM product_documents WHERE product_id = ${productId}`);
  } else {
    const base = slugify(`${m.name} ${input.mpn}`);
    let slug = base;
    for (let n = 2; await db.maybe(sql`SELECT 1 FROM products WHERE slug = ${slug}`); n++) slug = `${base}-${n}`;
    productId = (await db.one<{ id: string }>(sql`INSERT INTO products (slug, name, mpn, manufacturer_id, category_id, short_description, description, keywords, manufacturer_url, status, created_by_seller, approved_at)
      VALUES (${slug}, ${input.name}, ${input.mpn}, ${m.id}, ${input.categoryId}, ${input.shortDescription}, ${input.description}, ${input.keywords}, ${input.manufacturerUrl}, ${opts.status}, ${opts.sellerId ?? null}, CASE WHEN ${opts.status} = 'approved' THEN now() END) RETURNING id`)).id;
  }
  const defs = new Map((await db.many<{ key: string; filterable: boolean }>(sql`SELECT key, filterable FROM spec_definitions`)).map((d) => [d.key, d.filterable]));
  for (const s of specs) {
    if (!defs.has(s.key)) throw new UserError("One specification is not recognised. Reload the page and try again.");
    const options = (defs.get(s.key) && s.key !== "supply_voltage") || s.key === "power_rails" ? s.text.split(/\s*(?:,|\band\b)\s*/).map((x) => (s.key === "power_rails" ? x.replace(/\s*V$/i, "") : x)).filter(Boolean).slice(0, 12) : [];
    await db.run(sql`INSERT INTO product_specifications (product_id, spec_key, value_text, options, num_min, num_max, source_type, source_url, source_label) VALUES (${productId}, ${s.key}, ${s.text}, ${options}, ${s.min ?? s.max}, ${s.max ?? s.min}, ${s.type}, ${s.url}, ${s.type === "manufacturer" ? `${m.name} documentation` : s.type === "distributor" ? "Distributor listing" : "Link from seller"})`);
  }
  for (const d of docs) await db.run(sql`INSERT INTO product_documents (product_id, kind, title, url, publisher) VALUES (${productId}, ${d.kind}, ${d.title}, ${d.url}, ${m.name})`);
  const { n } = await db.one<{ n: number }>(sql`SELECT count(*) AS n FROM product_images WHERE product_id = ${productId}`);
  if (n + opts.imageKeys.length > 8) throw new UserError("A product can have up to 8 images.", { images: "Choose fewer images." });
  for (const [i, key] of opts.imageKeys.entries()) await db.run(sql`INSERT INTO product_images (product_id, url, alt, kind, sort) VALUES (${productId}, ${`/media/${key}`}, ${`${input.name}, photo ${n + i + 1}`}, 'photo', ${n + i})`);
  await refreshSearchText(db, productId);
  await audit(db, opts.by, opts.productId ? "product.edited" : "product.created", "product", productId, { mpn: input.mpn, status: opts.status });
  return productId;
}
export async function saveImages(fd: FormData) {
  const files = fd.getAll("images").filter(isUpload);
  if (files.length > 8) throw new UserError("Upload up to 8 images.", { images: "Choose fewer images." });
  const keys: string[] = [];
  for (const f of files) keys.push(await saveProductImage(f));
  return keys;
}
export async function reviewProduct(db: Db, productId: string, decision: "approved" | "rejected" | "removed", note: string | null, by: NonNullable<AuditActor>) {
  const p = await db.maybe<{ name: string; status: string; owner: string | null }>(sql`SELECT p.name, p.status, s.user_id AS owner FROM products p LEFT JOIN sellers s ON s.id = p.created_by_seller WHERE p.id = ${productId} FOR UPDATE OF p`);
  if (!p) throw new UserError("This product was not found.");
  if (decision !== "approved" && !note) throw new UserError("Give a reason the seller can act on.", { note: "Give a reason." });
  await db.run(sql`UPDATE products SET status = ${decision}, review_note = ${note}, approved_at = CASE WHEN ${decision} = 'approved' THEN coalesce(approved_at, now()) ELSE approved_at END WHERE id = ${productId}`);
  if (p.owner) await notify(db, p.owner, `Product ${decision}: ${p.name}`, note ?? "It is now in the shared catalogue.", "/seller/products");
  await audit(db, by, `product.${decision}`, "product", productId, { from: p.status, note });
}
export async function reviewListing(db: Db, offerId: string, decision: "active" | "rejected", note: string | null, by: NonNullable<AuditActor>) {
  const o = await db.maybe<{ name: string; owner: string; pstatus: string; status: string }>(sql`SELECT p.name, p.status AS pstatus, s.user_id AS owner, sp.status FROM seller_products sp JOIN products p ON p.id = sp.product_id JOIN sellers s ON s.id = sp.seller_id WHERE sp.id = ${offerId} FOR UPDATE OF sp`);
  if (!o || (o.status !== "pending" && !(decision === "rejected" && ["active", "paused"].includes(o.status)))) throw new UserError("This listing is no longer waiting for review.");
  if (decision === "active" && o.pstatus !== "approved") throw new UserError("Approve the product record first, then the listing.");
  if (decision === "rejected" && !note) throw new UserError("Give a reason the seller can act on.", { note: "Give a reason." });
  await db.run(sql`UPDATE seller_products SET status = ${decision}, review_note = ${note}, updated_at = now() WHERE id = ${offerId}`);
  await notify(db, o.owner, `Listing ${decision === "active" ? "approved" : "rejected"}: ${o.name}`, note ?? "Customers can now buy it.", `/seller/products/${offerId}`);
  await audit(db, by, `listing.${decision === "active" ? "approved" : "rejected"}`, "seller_product", offerId, { note });
}

export type EditableProduct = { id: string; kind: "part" | "project"; slug: string; name: string; mpn: string; manufacturer: string; category_id: string; short_description: string; description: string; keywords: string; manufacturer_url: string | null; status: string; review_note: string | null; featured: boolean; created_by_seller: string | null;
  specs: { key: string; text: string; min: number | null; max: number | null; url: string | null; type: string }[]; docs: { kind: string; title: string; url: string }[]; images: { id: string; url: string; alt: string; kind: string }[] };
export async function editableProduct(db: Db, productId: string): Promise<EditableProduct | null> {
  if (!id.safeParse(productId).success) return null;
  const p = await db.maybe<EditableProduct>(sql`SELECT p.*, m.name AS manufacturer FROM products p JOIN manufacturers m ON m.id = p.manufacturer_id WHERE p.id = ${productId}`);
  if (!p) return null;
  p.specs = await db.many(sql`SELECT x.spec_key AS key, x.value_text AS text, x.num_min AS min, x.num_max AS max, x.source_url AS url, x.source_type AS type FROM product_specifications x JOIN spec_definitions d ON d.key = x.spec_key WHERE x.product_id = ${productId} ORDER BY d.section, d.sort`);
  p.docs = await db.many(sql`SELECT kind, title, url FROM product_documents WHERE product_id = ${productId} ORDER BY title`);
  p.images = await db.many(sql`SELECT id, url, alt, kind FROM product_images WHERE product_id = ${productId} ORDER BY sort`);
  return p;
}
export const formLists = async (db: Db) => ({
  categories: await db.many<{ value: string; label: string }>(sql`SELECT id AS value, name AS label FROM categories WHERE active ORDER BY sort, name`),
  specs: await db.many<{ value: string; label: string }>(sql`SELECT key AS value, label || coalesce(' (' || unit || ')', '') AS label FROM spec_definitions ORDER BY label`),
  makers: (await db.many<{ name: string }>(sql`SELECT name FROM manufacturers WHERE slug <> 'seller-project' ORDER BY name`)).map((m) => m.name),
});
