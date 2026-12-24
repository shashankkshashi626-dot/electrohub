import "server-only";
import { cache } from "react";
import { asPublic, type Db, joinSql, type Sql, sql } from "./db";
import { searchTerms, searchText } from "@/lib/search-text.mjs";
import type { Part } from "@/lib/compat";

/** An offer can be bought when the seller, listing, stock and a delivery method are all live. */
export const LIVE_OFFER = sql`sp.status = 'active' AND s.status = 'approved' AND EXISTS (SELECT 1 FROM shipping_methods m WHERE m.seller_id = s.id AND m.active)`;

/** What a buyer saves on a listing right now. "was" is the lowest price in the 30 days before the offer began. */
export type Saving = { was: number | null; ends: string | null; bulk_min: number | null; bulk_price: number | null };
export const SAVING = sql`CASE WHEN deal_live(sp) THEN sp.deal_was_paise END AS was, CASE WHEN deal_live(sp) THEN sp.deal_ends_at END AS ends,
  CASE WHEN sp.bulk_paise < unit_price(sp, 1) THEN sp.bulk_min END AS bulk_min, CASE WHEN sp.bulk_paise < unit_price(sp, 1) THEN sp.bulk_paise END AS bulk_price`;

export type ProductCard = {
  id: string; slug: string; name: string; mpn: string; manufacturer: string; category: string; category_slug: string; short_description: string;
  image: string | null; image_alt: string | null; image_kind: "photo" | "illustration" | null; datasheet: string | null;
  highlights: { label: string; value: string }[]; offer_count: number; in_stock: boolean;
  best: ({ id: string; price: number; seller: string; available: number } & Saving) | null;
};
const CARD = sql`
  p.id, p.slug, p.name, p.mpn, m.name AS manufacturer, c.name AS category, c.slug AS category_slug, p.short_description,
  img.url AS image, img.alt AS image_alt, img.kind AS image_kind,
  (SELECT d.url FROM product_documents d WHERE d.product_id = p.id AND d.kind = 'datasheet' ORDER BY d.title LIMIT 1) AS datasheet,
  coalesce((SELECT json_agg(json_build_object('label', h.label, 'value', h.value_text)) FROM (
    SELECT d.label, x.value_text FROM product_specifications x JOIN spec_definitions d ON d.key = x.spec_key
    WHERE x.product_id = p.id AND d.highlight IS NOT NULL ORDER BY d.highlight, d.sort LIMIT 8) h), '[]') AS highlights,
  coalesce(o.offer_count, 0) AS offer_count, coalesce(o.in_stock, false) AS in_stock, o.best`;
const FROM = sql`
  FROM products p JOIN manufacturers m ON m.id = p.manufacturer_id JOIN categories c ON c.id = p.category_id
  LEFT JOIN LATERAL (SELECT url, alt, kind FROM product_images i WHERE i.product_id = p.id ORDER BY (kind = 'photo') DESC, sort LIMIT 1) img ON true
  LEFT JOIN LATERAL (
    SELECT count(*)::int AS offer_count, bool_or(inv.quantity > inv.reserved) AS in_stock, min(unit_price(sp, 1)) AS price,
      (array_agg(json_build_object('id', sp.id, 'price', unit_price(sp, 1), 'seller', s.business_name, 'available', inv.quantity - inv.reserved, 'was', z.was, 'ends', z.ends, 'bulk_min', z.bulk_min, 'bulk_price', z.bulk_price)
        ORDER BY (inv.quantity > inv.reserved) DESC, unit_price(sp, 1)))[1] AS best
    FROM seller_products sp JOIN sellers s ON s.id = sp.seller_id JOIN inventory inv ON inv.seller_product_id = sp.id CROSS JOIN LATERAL (SELECT ${SAVING}) z
    WHERE sp.product_id = p.id AND ${LIVE_OFFER}) o ON true`;

export type Query = {
  q?: string; category?: string; manufacturer: string[]; specs: Record<string, string[]>; volts?: number;
  minPaise?: number; maxPaise?: number; inStock?: boolean; sort: string; page: number; featured?: boolean;
};
const PAGE = 24;
const like = (t: string) => `%${t.replace(/[\\%_]/g, "\\$&")}%`;

function conditions(f: Query, skip?: string, any = false): Sql {
  const w: Sql[] = [sql`p.status = 'approved' AND p.kind = 'part'`, sql`c.active`];
  const terms = f.q ? searchTerms(f.q).filter((t) => !any || t.length > 2) : [];
  if (terms.length) w.push(sql`(${joinSql(terms.map((t) => (t.length > 2 ? sql`p.search_text LIKE ${like(t)}` : sql`' ' || p.search_text LIKE ${like(` ${t}`)}`)), any ? sql` OR ` : sql` AND `)})`);
  else if (f.q) w.push(sql`false`);
  if (f.category && skip !== "category") w.push(sql`c.slug = ${f.category}`);
  if (f.manufacturer.length && skip !== "manufacturer") w.push(sql`m.slug = ANY(${f.manufacturer})`);
  for (const [key, values] of Object.entries(f.specs))
    if (values.length && skip !== key) w.push(sql`EXISTS (SELECT 1 FROM product_specifications x WHERE x.product_id = p.id AND x.spec_key = ${key} AND x.options && ${values}::text[])`);
  if (f.volts !== undefined && skip !== "volts") w.push(sql`EXISTS (SELECT 1 FROM product_specifications x WHERE x.product_id = p.id AND x.spec_key = 'supply_voltage' AND ${f.volts}::float8 BETWEEN x.num_min AND x.num_max)`);
  if (f.minPaise !== undefined) w.push(sql`o.price >= ${f.minPaise}`);
  if (f.maxPaise !== undefined) w.push(sql`o.price <= ${f.maxPaise}`);
  if (f.inStock) w.push(sql`o.in_stock`);
  if (f.featured) w.push(sql`p.featured`);
  return joinSql(w, sql` AND `);
}
function ordering(f: Query): Sql {
  if (f.sort === "name") return sql`lower(p.name), p.id`;
  if (f.sort === "price-asc") return sql`o.price ASC NULLS LAST, lower(p.name)`;
  if (f.sort === "price-desc") return sql`o.price DESC NULLS LAST, lower(p.name)`;
  if (f.sort === "newest") return sql`p.approved_at DESC NULLS LAST, p.id`;
  const terms = f.q ? searchTerms(f.q) : [];
  if (!terms.length) return sql`p.featured DESC, c.sort, lower(p.name)`;
  const score = joinSql(terms.map((t) => sql`(CASE WHEN lower(p.mpn) = ${t} THEN 8 WHEN lower(p.mpn) LIKE ${like(t)} THEN 5 ELSE 0 END + CASE WHEN lower(p.name) LIKE ${like(t)} THEN 3 ELSE 0 END + CASE WHEN p.search_text LIKE ${like(t)} THEN 1 ELSE 0 END)`), sql` + `);
  return sql`(${score}) DESC, lower(p.name)`;
}

export type Facet = { key: string; label: string; options: { value: string; label: string; count: number }[] };
export type Results = { items: ProductCard[]; total: number; page: number; pages: number; facets: Facet[]; hasOffers: boolean; partial: boolean };

export async function searchCatalogue(db: Db, f: Query): Promise<Results> {
  let any = false;
  const total = async () => (await db.one<{ n: number }>(sql`SELECT count(*) AS n ${FROM} WHERE ${conditions(f, undefined, any)}`)).n;
  let n = await total();
  if (!n && f.q && searchTerms(f.q).length > 1) { any = true; n = await total(); }
  const pages = Math.max(1, Math.ceil(n / PAGE)), page = Math.min(Math.max(1, f.page), pages);
  const items = await db.many<ProductCard>(sql`SELECT ${CARD} ${FROM} WHERE ${conditions(f, undefined, any)} ORDER BY ${ordering(f)} LIMIT ${PAGE} OFFSET ${(page - 1) * PAGE}`);
  const { yes: hasOffers } = await db.one<{ yes: boolean }>(sql`SELECT EXISTS (SELECT 1 FROM seller_products sp JOIN sellers s ON s.id = sp.seller_id WHERE ${LIVE_OFFER}) AS yes`);
  const facets: Facet[] = [];
  type Opt = { value: string; label: string; count: number };
  const push = (key: string, label: string, options: Opt[]) => { if (options.length > 1 || (options.length === 1 && options[0].count < n)) facets.push({ key, label, options }); };
  push("category", "Category", await db.many<Opt>(sql`SELECT c.slug AS value, c.name AS label, count(*) AS count ${FROM} WHERE ${conditions(f, "category", any)} GROUP BY c.slug, c.name, c.sort ORDER BY c.sort`));
  push("manufacturer", "Manufacturer", await db.many<Opt>(sql`SELECT m.slug AS value, m.name AS label, count(*) AS count ${FROM} WHERE ${conditions(f, "manufacturer", any)} GROUP BY m.slug, m.name ORDER BY m.name`));
  const volts: Opt[] = [];
  for (const v of [1.8, 3.3, 5, 12, 24]) {
    const c = (await db.one<{ n: number }>(sql`SELECT count(*) AS n ${FROM} WHERE ${conditions({ ...f, volts: v }, undefined, any)}`)).n;
    if (c) volts.push({ value: String(v), label: `Runs at ${v} V`, count: c });
  }
  push("volts", "Operating voltage", volts);
  const defs = await db.many<{ key: string; label: string }>(sql`SELECT key, label FROM spec_definitions WHERE filterable AND key <> 'supply_voltage' ORDER BY CASE key WHEN 'interface' THEN 0 WHEN 'wireless' THEN 1 WHEN 'package' THEN 2 ELSE 3 END, sort`);
  for (const d of defs)
    push(d.key, d.label, await db.many<Opt>(sql`SELECT v AS value, v AS label, count(DISTINCT p.id) AS count ${FROM} JOIN product_specifications y ON y.product_id = p.id AND y.spec_key = ${d.key} CROSS JOIN LATERAL unnest(y.options) v WHERE ${conditions(f, d.key, any)} GROUP BY v ORDER BY v`));
  return { items, total: n, page, pages, facets, hasOffers, partial: any };
}

export const cards = (db: Db, where: Sql, order: Sql, max: number) =>
  db.many<ProductCard>(sql`SELECT ${CARD} ${FROM} WHERE p.status = 'approved' AND p.kind = 'part' AND c.active AND ${where} ORDER BY ${order} LIMIT ${max}`);
export const cardsByIds = async (db: Db, ids: string[]) => {
  const rows = await cards(db, sql`p.id = ANY(${ids}::uuid[])`, sql`p.name`, ids.length || 1);
  return ids.map((i) => rows.find((r) => r.id === i)).filter((r): r is ProductCard => !!r);
};
/** Ranked by units in orders that were not cancelled. Empty until real orders exist. */
export const bestSellers = (db: Db, max: number) => cards(db,
  sql`EXISTS (SELECT 1 FROM product_sales z WHERE z.product_id = p.id AND z.units > 0)`, sql`(SELECT z.units FROM product_sales z WHERE z.product_id = p.id) DESC`, max);

/** Products whose best listing has a price offer, the largest saving first. */
export const onOffer = (db: Db, max: number) => cards(db, sql`o.in_stock AND (o.best->>'was') IS NOT NULL`, sql`(o.best->>'price')::numeric / (o.best->>'was')::numeric, lower(p.name)`, max);

export type Category = { id: string; slug: string; name: string; description: string; image: string | null; products: number; units: number };
export const getCategories = cache(() => asPublic((db) => db.many<Category>(sql`
  SELECT c.id, c.slug, c.name, c.description, c.image, count(p.id) AS products, coalesce(sum(z.units), 0)::int AS units
  FROM categories c LEFT JOIN products p ON p.category_id = c.id AND p.status = 'approved' LEFT JOIN product_sales z ON z.product_id = p.id
  WHERE c.active GROUP BY c.id ORDER BY c.sort, c.name`)));

export type SpecRow = { key: string; label: string; section: string; text: string; options: string[]; min: number | null; max: number | null; source_type: "manufacturer" | "distributor" | "seller"; source_url: string | null; source_label: string | null };
export type Offer = Saving & { id: string; seller: string; seller_slug: string; price: number; lowest: number | null; available: number; note: string; city: string; state: string; methods: { name: string; fee: number; freeOver: number | null; note: string }[] };
export type ProductImage = { url: string; alt: string; kind: "photo" | "illustration"; note: string | null; credit: string | null; credit_url: string | null; licence: string | null; licence_url: string | null };
export type ProductDetail = {
  id: string; slug: string; name: string; mpn: string; status: string; kind: "part" | "project"; manufacturer: string; manufacturer_slug: string; manufacturer_site: string | null; manufacturer_url: string | null;
  category: string; category_slug: string; category_id: string; short_description: string; description: string; created_by_seller: string | null;
  images: ProductImage[]; documents: { kind: string; title: string; url: string; publisher: string }[];
  specs: SpecRow[]; offers: Offer[]; reviews: { rating: number; body: string; author_name: string; created_at: string }[];
};
export async function productDetail(db: Db, slug: string): Promise<ProductDetail | null> {
  const p = await db.maybe<ProductDetail>(sql`
    SELECT p.id, p.slug, p.name, p.mpn, p.status, p.kind, m.name AS manufacturer, m.slug AS manufacturer_slug, m.website AS manufacturer_site, p.manufacturer_url,
      c.name AS category, c.slug AS category_slug, c.id AS category_id, p.short_description, p.description, p.created_by_seller
    FROM products p JOIN manufacturers m ON m.id = p.manufacturer_id JOIN categories c ON c.id = p.category_id WHERE p.slug = ${slug}`);
  if (!p) return null;
  p.images = await db.many(sql`SELECT url, alt, kind, note, credit, credit_url, licence, licence_url FROM product_images WHERE product_id = ${p.id} ORDER BY (kind = 'photo') DESC, sort`);
  p.documents = await db.many(sql`SELECT kind, title, url, publisher FROM product_documents WHERE product_id = ${p.id} ORDER BY (kind = 'datasheet') DESC, title`);
  p.specs = await specsOf(db, p.id);
  p.offers = await db.many(sql`
    SELECT sp.id, s.business_name AS seller, s.slug AS seller_slug, unit_price(sp, 1) AS price, lowest_price(sp.id) AS lowest, ${SAVING}, inv.quantity - inv.reserved AS available, sp.seller_note AS note, s.city, s.state,
      (SELECT json_agg(json_build_object('name', m.name, 'fee', m.fee_paise, 'freeOver', m.free_over_paise, 'note', m.note) ORDER BY m.fee_paise) FROM shipping_methods m WHERE m.seller_id = s.id AND m.active) AS methods
    FROM seller_products sp JOIN sellers s ON s.id = sp.seller_id JOIN inventory inv ON inv.seller_product_id = sp.id
    WHERE sp.product_id = ${p.id} AND ${LIVE_OFFER} ORDER BY (inv.quantity > inv.reserved) DESC, unit_price(sp, 1)`);
  p.reviews = await db.many(sql`SELECT rating, body, author_name, created_at FROM reviews WHERE product_id = ${p.id} AND NOT hidden ORDER BY created_at DESC LIMIT 20`);
  return p;
}
export const specsOf = (db: Db, productId: string) => db.many<SpecRow>(sql`
  SELECT d.key, d.label, d.section, x.value_text AS text, x.options, x.num_min AS min, x.num_max AS max, x.source_type, x.source_url, x.source_label
  FROM product_specifications x JOIN spec_definitions d ON d.key = x.spec_key WHERE x.product_id = ${productId}
  ORDER BY array_position(ARRAY['overview','electrical','mechanical','connectivity','operating'], d.section), d.sort`);
export const getProduct = cache((slug: string) => asPublic((db) => productDetail(db, slug)));

export async function partFor(db: Db, slug: string): Promise<(Part & { slug: string }) | null> {
  const p = await db.maybe<{ id: string; mpn: string }>(sql`SELECT id, mpn FROM products WHERE slug = ${slug} AND status = 'approved' AND kind = 'part'`);
  return p && { slug, name: p.mpn, specs: await specsOf(db, p.id) };
}
export const productOptions = () => asPublic((db) => db.many<{ id: string; slug: string; name: string; mpn: string; manufacturer: string }>(sql`
  SELECT p.id, p.slug, p.name, p.mpn, m.name AS manufacturer FROM products p JOIN manufacturers m ON m.id = p.manufacturer_id WHERE p.status = 'approved' AND p.kind = 'part' ORDER BY p.name LIMIT 2000`));

/** Call after any change to a product's name, specs or keywords. */
export async function refreshSearchText(db: Db, productId: string) {
  const r = await db.one<{ parts: string[] }>(sql`
    SELECT ARRAY[p.name, p.mpn, m.name, c.name, p.short_description, p.keywords] || coalesce((SELECT array_agg(value_text) FROM product_specifications WHERE product_id = p.id), '{}') AS parts
    FROM products p JOIN manufacturers m ON m.id = p.manufacturer_id JOIN categories c ON c.id = p.category_id WHERE p.id = ${productId}`);
  await db.run(sql`UPDATE products SET search_text = ${searchText(r.parts)} WHERE id = ${productId}`);
}
