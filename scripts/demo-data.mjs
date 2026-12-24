// node scripts/demo-data.mjs
// Local only: adds one demo seller with made-up prices, stock and projects. Safe to run again, never overwrites edits.
import { randomBytes, randomUUID } from "node:crypto";
import { copyFileSync, mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { hash } from "@node-rs/argon2";
import { projects } from "../db/seed/projects.mjs";
import { loadEnv, ownerClient, root } from "./lib.mjs";

// slug, price in rupees, stock
const offers = [
  ["raspberry-pi-4-model-b", 5499, 25],
  ["arduino-uno-r3", 2299, 40],
  ["esp32-devkitc-v4", 899, 60],
  ["bosch-bme280", 449, 80],
  ["semtech-sx1278", 379, 50],
  ["stm32f103c8t6", 249, 120],
  ["ti-ads1115", 329, 75],
  ["ti-drv8825", 219, 90],
  ["ti-ina219", 259, 70],
  ["ti-tlv1117lv33", 49, 300],
  ["raspberry-pi-pico-2", 549, 60],
  ["arduino-nano", 1899, 35],
  ["bosch-bmp390", 399, 70],
  ["ti-tmp117", 289, 80],
  ["esp32-wroom-32e-n4", 319, 100],
  ["ti-pcf8574", 89, 150],
  ["raspberry-pi-rp2040", 119, 200],
  ["ti-drv8833", 149, 90],
  ["ti-lm2596s-5", 179, 110],
  ["ti-ina226", 299, 65],
  ["amd-ryzen-5-7600", 17999, 20],
  ["asus-prime-b650em-a-wifi", 14999, 15],
  ["kingston-fury-beast-ddr5-16gb", 5499, 40],
  ["asus-dual-rtx-4060-oc", 28999, 12],
  ["samsung-990-2tb", 14999, 30],
  ["seagate-barracuda-2tb", 5999, 35],
  ["corsair-rm750e", 9499, 18],
  ["fractal-pop-air-rgb", 8499, 10],
  ["cooler-master-hyper-212-black", 3999, 25],
  ["arctic-p12-pwm-pst", 749, 80],
  ["benq-gw2490", 9499, 16],
  ["logitech-k120", 699, 70],
  ["logitech-m185", 799, 90],
  ["logitech-c270", 1999, 30],
  ["logitech-h390", 2999, 28],
];

// slug, offer price in rupees, days
const deals = [["amd-ryzen-5-7600", 16499, 12], ["raspberry-pi-pico-2", 469, 9], ["logitech-m185", 649, 14], ["samsung-990-2tb", 13499, 7], ["esp32-devkitc-v4", 799, 10]];
// slug, price for each in rupees, smallest quantity
const bulk = [["ti-tlv1117lv33", 39, 25], ["stm32f103c8t6", 215, 10], ["bosch-bme280", 405, 10], ["arctic-p12-pwm-pst", 679, 3]];

loadEnv();
const url = process.env.DATABASE_ADMIN_URL || process.env.DATABASE_URL;
if (!url || !["localhost", "127.0.0.1"].includes(new URL(url).hostname)) {
  console.error("Demo data can only be added to a database on this computer.");
  process.exit(1);
}

const email = "demo-seller@example.com";
const db = await ownerClient();
try {
  await db.query("BEGIN");
  let seller = (await db.query("SELECT s.id FROM sellers s JOIN users u ON u.id = s.user_id WHERE u.email = $1", [email])).rows[0];
  if (!seller) {
    // Set DEV_SELLER_PASSWORD in .env to log in as the demo seller. Without it nobody can.
    const user = (await db.query("INSERT INTO users (email, password_hash, role, email_verified_at) VALUES ($1,$2,'seller',now()) RETURNING id", [email, await hash(process.env.DEV_SELLER_PASSWORD || randomBytes(32).toString("hex"))])).rows[0];
    await db.query("INSERT INTO user_profiles (user_id, full_name) VALUES ($1,'Demo Seller')", [user.id]);
    seller = (await db.query(
      `INSERT INTO sellers (user_id, slug, business_name, contact_person, email, phone, address, city, state, pin, business_type, about, status, reviewed_at)
       VALUES ($1,'demo-electronics','Demo Electronics (sample)','Demo Seller',$2,'9000000000','Sample address','Bengaluru','Karnataka','560001','Distributor','Sample seller for local testing. Prices and stock are made up.','approved',now()) RETURNING id`,
      [user.id, email])).rows[0];
    await db.query("INSERT INTO shipping_methods (seller_id, name, fee_paise, free_over_paise, note) VALUES ($1,'Standard courier',5000,100000,'Sample delivery method')", [seller.id]);
    await db.query("INSERT INTO audit_logs (actor_email, action, entity, entity_id) VALUES ('command line','demo.seller_created','seller',$1)", [seller.id]);
  }
  let added = 0;
  for (const [slug, rupees, stock] of offers) {
    const offer = (await db.query(
      `INSERT INTO seller_products (seller_id, product_id, price_paise, seller_note, status)
       SELECT $1, id, $3, 'Sample price for local testing.', 'active' FROM products WHERE slug = $2 AND status = 'approved'
       ON CONFLICT DO NOTHING RETURNING id`, [seller.id, slug, rupees * 100])).rows[0];
    if (!offer) continue;
    await db.query("INSERT INTO inventory (seller_product_id, quantity, low_stock_threshold) VALUES ($1,$2,5)", [offer.id, stock]);
    added++;
  }
  // Sample offers, added once. The sample prices are given an older start date because an offer needs a price history.
  let sampleOffers = 0;
  const seen = (await db.query(`SELECT EXISTS (SELECT 1 FROM price_history h JOIN seller_products sp ON sp.id = h.seller_product_id WHERE sp.seller_id = $1 AND h.kind = 'deal')
    OR EXISTS (SELECT 1 FROM seller_products WHERE seller_id = $1 AND bulk_min IS NOT NULL) AS yes`, [seller.id])).rows[0].yes;
  if (!seen) {
    await db.query("UPDATE price_history h SET starts_at = now() - interval '45 days' FROM seller_products sp WHERE sp.id = h.seller_product_id AND sp.seller_id = $1 AND h.ends_at IS NULL", [seller.id]);
    const set = async (change, slug, ...values) => { sampleOffers += (await db.query(`UPDATE seller_products sp SET ${change} FROM products p WHERE p.id = sp.product_id AND sp.seller_id = $1 AND p.slug = $2 AND sp.status = 'active' AND sp.price_paise > $3`, [seller.id, slug, ...values])).rowCount; };
    for (const [slug, rupees, days] of deals) await set("deal_paise = $3, deal_ends_at = now() + make_interval(days => $4)", slug, rupees * 100, days);
    for (const [slug, rupees, min] of bulk) await set("bulk_paise = $3, bulk_min = $4", slug, rupees * 100, min);
  }
  // Sample projects. A project the seller has deleted keeps its product record, so it is not added again.
  let sampleProjects = 0;
  const owner = (await db.query("SELECT user_id FROM sellers WHERE id = $1", [seller.id])).rows[0].user_id, uploads = resolve(root, process.env.UPLOAD_DIR ?? ".data/uploads");
  const one = async (q, v) => (await db.query(q, v)).rows[0];
  for (const [slug, title, rupees, stock, summary, description, parts] of [...projects].reverse()) {
    const product = await one(`INSERT INTO products (kind, slug, name, mpn, manufacturer_id, category_id, short_description, description)
      SELECT 'project', $1, $2, $3, m.id, c.id, $4, $5 FROM manufacturers m, categories c WHERE m.slug = 'seller-project' AND c.slug = 'projects' ON CONFLICT DO NOTHING RETURNING id`, [slug, title, `PROJECT-${slug.toUpperCase()}`, summary, description]);
    if (!product) continue;
    const key = `product/${randomUUID()}.webp`;
    mkdirSync(join(uploads, "product"), { recursive: true });
    copyFileSync(join(root, "db/seed/projects", `${slug}.webp`), join(uploads, key));
    const project = await one("INSERT INTO projects (user_id, name, notes) VALUES ($1,$2,'Sample project for local testing.') RETURNING id", [owner, title]);
    const shared = await one(`INSERT INTO shared_projects (project_id, user_id, slug, title, summary, description, maker_name, image_key, price_paise, stock, product_id)
      VALUES ($1,$2,$3,$4,$5,$6,'Demo Electronics (sample)',$7,$8,$9,$10) RETURNING id`, [project.id, owner, slug, title, summary, description, key, rupees * 100, stock, product.id]);
    for (const [part, quantity] of parts) {
      if (!(await db.query("INSERT INTO bom_items (project_id, product_id, quantity) SELECT $1, id, $3 FROM products WHERE slug = $2", [project.id, part, quantity])).rowCount) throw new Error(`${slug} uses ${part}, which is not in the catalogue.`);
      await db.query("INSERT INTO shared_project_parts (shared_id, product_id, quantity) SELECT $1, id, $3 FROM products WHERE slug = $2", [shared.id, part, quantity]);
    }
    const offer = await one("INSERT INTO seller_products (seller_id, product_id, price_paise, seller_note, status) VALUES ($1,$2,$3,'Sample project for local testing. The picture is a drawing.','active') RETURNING id", [seller.id, product.id, rupees * 100]);
    await db.query("INSERT INTO inventory (seller_product_id, quantity) VALUES ($1,$2)", [offer.id, stock]);
    await db.query("INSERT INTO product_images (product_id, url, alt, kind) VALUES ($1,$2,$3,'illustration')", [product.id, `/media/${key}`, `Drawing of ${title}`]);
    // Approving it opens the sale through the database trigger. The times keep the list in the order above.
    await db.query("UPDATE shared_projects SET status = 'approved', reviewed_at = clock_timestamp() WHERE id = $1", [shared.id]);
    sampleProjects++;
  }
  await db.query("COMMIT");
  console.log(`demo data ready (${added} new listings, ${sampleOffers} sample offers, ${sampleProjects} sample projects)`);
} catch (e) {
  await db.query("ROLLBACK");
  throw e;
} finally {
  await db.end();
}
