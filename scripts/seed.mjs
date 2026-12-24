import { loadEnv, ownerClient } from "./lib.mjs";
import * as c from "../db/seed/catalogue.mjs";
import { pages } from "../db/seed/content.mjs";
import { photos } from "../db/seed/photos.mjs";
import { searchText } from "../src/lib/search-text.mjs";

/** Idempotent. Adds missing reference data and never overwrites what administrators have edited. */
export async function seed(log = console.log) {
  const db = await ownerClient();
  const q = (text, values) => db.query(text, values);
  try {
    await q("BEGIN");
    await q("SELECT set_config('app.role', 'system', true)");
    for (const [key, label, section, unit, filterable, highlight, sort] of c.specDefinitions)
      await q("INSERT INTO spec_definitions VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT DO NOTHING", [key, label, section, unit, filterable, highlight, sort]);
    for (const m of c.manufacturers) await q("INSERT INTO manufacturers (slug,name,website) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING", m);
    for (const [i, [slug, name, desc]] of c.categories.entries())
      await q("INSERT INTO categories (slug,name,description,image,sort) VALUES ($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING", [slug, name, desc, `/parts/cat-${slug}.webp`, i]);
    let added = 0;
    for (const p of c.products) {
      const m = c.manufacturers.find((x) => x[0] === p.manufacturer);
      const cat = c.categories.find((x) => x[0] === p.category);
      const text = searchText([p.name, p.mpn, m[1], cat[1], p.short, p.keywords, ...p.specs.map((s) => s[1])]);
      const row = (await q(
        `INSERT INTO products (slug,name,mpn,manufacturer_id,category_id,short_description,description,keywords,manufacturer_url,status,featured,search_text,approved_at)
         SELECT $1,$2,$3,m.id,k.id,$6,$7,$8,$9,'approved',$10,$11,now() FROM manufacturers m, categories k WHERE m.slug=$4 AND k.slug=$5
         ON CONFLICT DO NOTHING RETURNING id`,
        [p.slug, p.name, p.mpn, p.manufacturer, p.category, p.short, p.description, p.keywords, p.url, !!p.featured, text])).rows[0];
      if (!row) continue;
      added++;
      for (const [key, value, o = {}] of p.specs) {
        const [url, label] = o.dist ?? o.src ?? [p.source, `${m[1]} documentation`];
        await q("INSERT INTO product_specifications (product_id,spec_key,value_text,options,num_min,num_max,source_type,source_url,source_label) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)",
          [row.id, key, value, o.options ?? [], o.min ?? null, o.max ?? null, o.dist ? "distributor" : "manufacturer", url, label]);
      }
      await q("INSERT INTO product_images (product_id,url,alt,kind) VALUES ($1,$2,$3,'illustration')", [row.id, `/parts/${p.image}.svg`, `Illustration of the ${p.mpn} package style`]);
      if (photos[p.slug])
        await q("INSERT INTO product_images (product_id,url,kind,alt,note,credit,credit_url,licence,licence_url) VALUES ($1,$2,'photo',$3,$4,$5,$6,$7,$8)", [row.id, `/parts/photo-${p.slug}.webp`, ...photos[p.slug]]);
      for (const [kind, title, url] of p.docs) await q("INSERT INTO product_documents (product_id,kind,title,url,publisher) VALUES ($1,$2,$3,$4,$5)", [row.id, kind, title, url, m[1]]);
    }
    for (const [kind, title, url, publisher, description, cat] of c.resources)
      await q("INSERT INTO resources (kind,title,url,publisher,description,category_id) SELECT $1,$2,$3,$4,$5,id FROM categories WHERE slug=$6 ON CONFLICT DO NOTHING", [kind, title, url, publisher, description, cat]);
    for (const [slug, title, draft, body] of pages)
      await q("INSERT INTO content_pages (slug,title,body,is_draft) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING", [slug, title, body, draft]);
    await q("COMMIT");
    log(`seed complete (${added} new products)`);
  } catch (e) {
    await q("ROLLBACK");
    throw e;
  } finally {
    await db.end();
  }
}

if (process.argv[1]?.endsWith("seed.mjs")) {
  loadEnv();
  await seed();
}
