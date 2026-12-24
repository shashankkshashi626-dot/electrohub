import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { asActor, asPublic, asSystem, closePool, sql, type Actor } from "@/server/db";
import { addToCart, setQuantity } from "@/server/cart";
import { applyTransition, expireUnpaidOrders, placeOrder, quoteCart, type PlaceInput } from "@/server/orders";
import { capture, handleWebhook, processRefund, startPayment, verifyPayment } from "@/server/payments";
import { reviewListing } from "@/server/products";
import { decideSeller, submitApplication, type Application } from "@/server/sellers";
import { checkPassword, registerUser, resetPassword } from "@/server/auth";
import { writeSettings } from "@/server/settings";
import { onOffer, searchCatalogue, type Query } from "@/server/catalogue";
import { decrypt, encrypt, hmacHex, sha256 } from "@/server/crypto";
import { hit } from "@/server/rate-limit";
import { approvedProject, approvedProjects, reviewShared, shareProject } from "@/server/shared-projects";
import { changeOffer, endDeal, setBulk, setDeal } from "@/server/offers";
import { savePrivateFile, saveProductImage } from "@/server/storage";
import type { SellerOrderStatus } from "@/lib/order-state";

type U = { id: string; email: string };
const user = async (name: string): Promise<U> => { const email = `${name}@test.example`; return { id: await registerUser({ name, email, password: "correct horse battery", phone: null }), email }; };
const as = (u: U, role = "customer", sellerId: string | null = null): Actor => ({ role, userId: u.id, sellerId });
const address = { label: "Home", fullName: "Test Buyer", phone: "+919876543210", line1: "1 Test Street", line2: null, city: "Bengaluru", state: "Karnataka" as const, pin: "560001" };
const application = (businessName: string): Application => ({ businessName, contactPerson: "Owner", email: "biz@test.example", phone: "+919876543210", address: "2 Test Road", state: "Karnataka", city: "Bengaluru", pin: "560001", gstin: null, businessType: "Retailer", website: null, categories: [] });
let admin: U, buyer: U, other: U, sellers: { u: U; id: string; offer: string; method: string }[];
const stock = (offer: string) => asPublic((db) => db.one<{ quantity: number; reserved: number }>(sql`SELECT quantity, reserved FROM inventory WHERE seller_product_id = ${offer}`));
const order = async (u: U, method: "cod" | "razorpay" = "cod", patch: Partial<PlaceInput> = {}) => {
  const q = await asActor(as(u), (db) => quoteCart(db, as(u)));
  return placeOrder({ userId: u.id, email: u.email, contactName: "Test Buyer", contactPhone: "+919876543210", address, choices: {}, method, expectedTotal: q.total, ...patch });
};
const put = (u: U, offer: string, n = 1) => asActor(as(u), (db) => addToCart(db, as(u), offer, n));
const partsOf = (orderId: string) => asSystem((db) => db.many<{ id: string; seller_id: string; status: string }>(sql`SELECT id, seller_id, status FROM seller_orders WHERE order_id = ${orderId} ORDER BY created_at, id`));
const move = (id: string, to: SellerOrderStatus, s: (typeof sellers)[0], extra = {}) => asSystem((db) => applyTransition(db, id, to, "seller", s.u, extra, s.id));

beforeAll(async () => {
  admin = await user("admin"); buyer = await user("buyer"); other = await user("other");
  await asSystem((db) => db.run(sql`UPDATE users SET role = 'admin' WHERE id = ${admin.id}`));
  await asSystem((db) => writeSettings(db, { codEnabled: true }));
  sellers = [];
  for (const [i, name] of ["Alpha Parts", "Beta Circuits"].entries()) {
    const u = await user(`seller${i}`), id = await asSystem((db) => submitApplication(db, u, application(name), []));
    await asSystem((db) => decideSeller(db, id, "approved", null, admin));
    const offer = await asActor(as(u, "seller", id), async (db) => {
      const o = await db.one<{ id: string }>(sql`INSERT INTO seller_products (seller_id, product_id, price_paise, status) SELECT ${id}, id, ${10000 + i * 5000}, 'pending' FROM products WHERE slug = ${["bosch-bme280", "ti-ads1115"][i]} RETURNING id`);
      await db.run(sql`INSERT INTO inventory (seller_product_id, quantity) VALUES (${o.id}, 10)`);
      return o.id;
    });
    const method = await asActor(as(u, "seller", id), (db) => db.one<{ id: string }>(sql`INSERT INTO shipping_methods (seller_id, name, fee_paise, free_over_paise) VALUES (${id}, 'Courier', 5000, 100000) RETURNING id`));
    await asSystem((db) => reviewListing(db, offer, "active", null, admin));
    sellers.push({ u, id, offer, method: method.id });
  }
});
afterAll(closePool);

describe("row-level security", () => {
  it("runs as a role that cannot bypass policies", async () => expect(await asPublic((db) => db.one(sql`SELECT rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user`))).toEqual({ rolsuper: false, rolbypassrls: false }));
  it("shows no private rows without an identity", async () => { for (const t of ["orders", "user_profiles", "carts", "seller_documents", "audit_logs"]) expect((await asPublic((db) => db.run(sql`SELECT * FROM ${sql([t] as unknown as TemplateStringsArray)}`))).rowCount).toBe(0); });
  it("stops one seller changing another seller's offer or stock", async () => {
    const a = as(sellers[0].u, "seller", sellers[0].id);
    expect((await asActor(a, (db) => db.run(sql`UPDATE seller_products SET price_paise = 1 WHERE id = ${sellers[1].offer}`))).rowCount).toBe(0);
    expect((await asActor(a, (db) => db.run(sql`UPDATE inventory SET quantity = 0 WHERE seller_product_id = ${sellers[1].offer}`))).rowCount).toBe(0);
    await expect(asActor(a, (db) => db.run(sql`INSERT INTO shipping_methods (seller_id, name, fee_paise) VALUES (${sellers[1].id}, 'x', 0)`))).rejects.toThrow(/row-level security/);
  });
  it("keeps guest carts apart", async () => {
    const g1: Actor = { role: "public", guest: sha256("one") }, g2: Actor = { role: "public", guest: sha256("two") };
    await asActor(g1, (db) => addToCart(db, g1, sellers[0].offer, 1));
    expect((await asActor(g2, (db) => db.run(sql`SELECT * FROM cart_items`))).rowCount).toBe(0);
    expect((await asActor(g1, (db) => db.run(sql`SELECT * FROM cart_items`))).rowCount).toBe(1);
  });
  it("makes the audit log append-only", async () => { await expect(asSystem((db) => db.run(sql`DELETE FROM audit_logs`))).rejects.toThrow(); await expect(asSystem((db) => db.run(sql`UPDATE audit_logs SET action = 'x'`))).rejects.toThrow(); });
});

describe("accounts", () => {
  it("accepts only the right password and never stores it", async () => {
    expect(await checkPassword(buyer.email, "correct horse battery")).toBe(buyer.id); expect(await checkPassword(buyer.email, "wrong")).toBeNull(); expect(await checkPassword("nobody@test.example", "x")).toBeNull();
    expect((await asSystem((db) => db.one<{ password_hash: string }>(sql`SELECT password_hash FROM users WHERE id = ${buyer.id}`))).password_hash).toMatch(/^\$argon2id\$/);
  });
  it("refuses a second account for one email", async () => { await expect(user("buyer")).rejects.toThrow(/already exists/); });
  it("uses a reset link once and ends sessions", async () => {
    const u = await user("reset");
    await asSystem(async (db) => { await db.run(sql`INSERT INTO auth_tokens VALUES (${sha256("tok")}, ${u.id}, 'reset_password', now() + interval '5 minutes')`); await db.run(sql`INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ('s', ${u.id}, now() + interval '1 day')`); });
    await resetPassword("tok", "another good password");
    expect(await checkPassword(u.email, "another good password")).toBe(u.id);
    expect((await asSystem((db) => db.run(sql`SELECT 1 FROM sessions WHERE user_id = ${u.id}`))).rowCount).toBe(0);
    await expect(resetPassword("tok", "third good password")).rejects.toThrow(/expired/);
  });
  it("limits repeated attempts", async () => { const r = []; for (let i = 0; i < 4; i++) r.push(await hit("test:limit", 3, 60)); expect(r).toEqual([true, true, true, false]); });
  it("encrypts payout details", () => { const c = encrypt("123456789012"); expect(c).not.toContain("123456789012"); expect(decrypt(c)).toBe("123456789012"); });
});

describe("seller approval", () => {
  it("never approves by itself, and needs a reason to reject", async () => {
    const u = await user("newseller"), id = await asSystem((db) => submitApplication(db, u, application("Gamma"), []));
    expect(await asPublic((db) => db.one(sql`SELECT status FROM sellers WHERE id = ${id}`))).toEqual({ status: "pending" });
    await expect(asSystem((db) => decideSeller(db, id, "rejected", null, admin))).rejects.toThrow(/reason/);
    await asSystem((db) => decideSeller(db, id, "rejected", "Document unreadable", admin));
    expect((await asSystem((db) => db.one<{ role: string }>(sql`SELECT role FROM users WHERE id = ${u.id}`))).role).toBe("customer");
    await asSystem((db) => submitApplication(db, u, application("Gamma"), []));
    await expect(asSystem((db) => submitApplication(db, u, application("Gamma"), []))).rejects.toThrow(/already being reviewed/);
  });
  it("hides a suspended seller's offers", async () => {
    await asSystem((db) => decideSeller(db, sellers[1].id, "suspended", "Test", admin));
    await expect(put(other, sellers[1].offer)).rejects.toThrow(/no longer available/);
    await asSystem((db) => decideSeller(db, sellers[1].id, "approved", null, admin));
  });
});

describe("search", () => {
  const find = async (q: string, extra: Partial<Query> = {}) => { const r = await asPublic((db) => searchCatalogue(db, { q, manufacturer: [], specs: {}, sort: "relevance", page: 1, ...extra })); return { slugs: r.items.map((i) => i.slug), partial: r.partial, r }; };
  it.each([["ESP32", "esp32-devkitc-v4"], ["Arduino UNO", "arduino-uno-r3"], ["STM32", "stm32f103c8t6"], ["BME280", "bosch-bme280"], ["LoRa SX1278", "semtech-sx1278"], ["3.3V regulator", "ti-tlv1117lv33"], ["16-bit ADC", "ti-ads1115"], ["Raspberry Pi", "raspberry-pi-4-model-b"]])("finds %s first", async (q, slug) => { const f = await find(q); expect(f.slugs[0]).toBe(slug); expect(f.partial).toBe(false); });
  it("treats wildcards and quotes as text", async () => { expect((await find("%")).slugs).toEqual([]); await find("'; DELETE FROM product_images; --"); expect((await find("xyzzy' OR 'a'='a")).slugs).toEqual([]); expect((await find("BME280")).r.items[0].image).toBeTruthy(); });
  it("filters by voltage and interface together", async () => { const f = await find("", { q: undefined, volts: 3.3, specs: { interface: ["I2C"] } }); expect(f.slugs.sort()).toEqual(["bosch-bme280", "bosch-bmp390", "esp32-wroom-32e-n4", "raspberry-pi-pico-2", "raspberry-pi-rp2040", "stm32f103c8t6", "ti-ads1115", "ti-ina219", "ti-ina226", "ti-pcf8574", "ti-tmp117"]); });
  it("sorts by real prices with unpriced parts last", async () => { const f = await find("", { q: undefined, sort: "price-asc" }); expect(f.slugs.slice(0, 2)).toEqual(["bosch-bme280", "ti-ads1115"]); });
});

describe("orders", () => {
  it("splits a two-seller order and reserves stock", async () => {
    await put(buyer, sellers[0].offer, 2); await put(buyer, sellers[1].offer, 1);
    const o = await order(buyer), parts = await partsOf(o.id);
    expect(parts.map((p) => p.seller_id).sort()).toEqual(sellers.map((s) => s.id).sort());
    expect(await stock(sellers[0].offer)).toEqual({ quantity: 10, reserved: 2 });
    const total = await asSystem((db) => db.one<{ total_paise: number }>(sql`SELECT total_paise FROM orders WHERE id = ${o.id}`));
    expect(total.total_paise).toBe(20000 + 5000 + 15000 + 5000);
    // Each seller sees only their own part, and another customer sees nothing.
    const view = await asActor(as(sellers[0].u, "seller", sellers[0].id), async (db) => ({ so: await db.many<{ seller_id: string }>(sql`SELECT seller_id FROM seller_orders`), items: await db.many<{ seller_id: string }>(sql`SELECT seller_id FROM order_items`), orders: (await db.run(sql`SELECT 1 FROM orders`)).rowCount }));
    expect(new Set(view.so.map((x) => x.seller_id))).toEqual(new Set([sellers[0].id])); expect(new Set(view.items.map((x) => x.seller_id))).toEqual(new Set([sellers[0].id])); expect(view.orders).toBe(0);
    expect((await asActor(as(other), (db) => db.run(sql`SELECT 1 FROM orders`))).rowCount).toBe(0);
    // Another seller cannot move it; the owner cannot skip steps.
    const mine = parts.find((p) => p.seller_id === sellers[0].id)!;
    await expect(move(mine.id, "accepted", sellers[1])).rejects.toThrow(/not found/); await expect(move(mine.id, "delivered", sellers[0])).rejects.toThrow(/cannot be changed/);
    await move(mine.id, "accepted", sellers[0]); await move(mine.id, "processing", sellers[0]);
    await expect(move(mine.id, "shipped", sellers[0])).rejects.toThrow(/carrier/);
    await move(mine.id, "shipped", sellers[0], { carrier: "Post", tracking: "T1" });
    expect(await stock(sellers[0].offer)).toEqual({ quantity: 8, reserved: 0 });
    await move(mine.id, "delivered", sellers[0]);
    // The other part is cancelled by the customer, which frees its stock.
    const theirs = parts.find((p) => p.seller_id === sellers[1].id)!;
    await expect(asSystem((db) => applyTransition(db, theirs.id, "cancelled", "customer", other, {}, undefined, other.id))).rejects.toThrow(/not found/);
    await asSystem((db) => applyTransition(db, theirs.id, "cancelled", "customer", buyer, {}, undefined, buyer.id));
    expect(await stock(sellers[1].offer)).toEqual({ quantity: 10, reserved: 0 });
    expect(await asSystem((db) => db.one(sql`SELECT status FROM orders WHERE id = ${o.id}`))).toEqual({ status: "placed" });
  });
  it("ignores a total sent by the browser that does not match", async () => {
    await put(buyer, sellers[0].offer);
    await expect(order(buyer, "cod", { expectedTotal: 1 })).rejects.toThrow(/changed/);
    expect((await stock(sellers[0].offer)).reserved).toBe(0);
    await asSystem((db) => db.run(sql`DELETE FROM cart_items`));
  });
  it("never sells the same last unit twice", async () => {
    await asSystem((db) => db.run(sql`UPDATE inventory SET quantity = 1 WHERE seller_product_id = ${sellers[1].offer}`));
    await put(buyer, sellers[1].offer); await put(other, sellers[1].offer);
    const r = await Promise.allSettled([order(buyer), order(other)]);
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    expect(await stock(sellers[1].offer)).toEqual({ quantity: 1, reserved: 1 });
    await asSystem((db) => db.run(sql`DELETE FROM cart_items`)); await asSystem((db) => db.run(sql`UPDATE inventory SET quantity = 20 WHERE seller_product_id = ${sellers[1].offer}`));
  });
  it("places one order when submitted twice at once", async () => { await put(buyer, sellers[0].offer); const r = await Promise.allSettled([order(buyer), order(buyer)]); expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1); });
  it("limits quantity to available stock", async () => { await expect(put(other, sellers[0].offer, 500)).rejects.toThrow(/Only/); await put(other, sellers[0].offer, 1); await expect(asActor(as(other), (db) => setQuantity(db, as(other), sellers[0].offer, 999))).rejects.toThrow(/Only/); await asSystem((db) => db.run(sql`DELETE FROM cart_items`)); });
  it("blocks products whose tax rate is missing, and applies it once set", async () => {
    await asSystem((db) => writeSettings(db, { taxMode: "exclusive" })); await put(buyer, sellers[0].offer);
    await expect(order(buyer)).rejects.toThrow(/Tax has not been set up/);
    await asSystem((db) => db.run(sql`INSERT INTO tax_rules (category_id, rate_bps) VALUES (NULL, 1000)`));
    const o = await order(buyer);
    expect(await asSystem((db) => db.one(sql`SELECT subtotal_paise, tax_paise, total_paise FROM orders WHERE id = ${o.id}`))).toEqual({ subtotal_paise: 10000, tax_paise: 1000, total_paise: 16000 });
    await asSystem((db) => writeSettings(db, { taxMode: "off" }));
  });
  it("closes returns after the configured window", async () => {
    await put(buyer, sellers[0].offer); const [p] = await partsOf((await order(buyer)).id), s = sellers[0];
    await move(p.id, "accepted", s); await move(p.id, "processing", s); await move(p.id, "shipped", s, { carrier: "Post", tracking: "T2" }); await move(p.id, "delivered", s);
    await asSystem(async (db) => { await writeSettings(db, { returnWindowDays: 7 }); await db.run(sql`UPDATE seller_orders SET delivered_at = now() - interval '8 days' WHERE id = ${p.id}`); });
    const ask = () => asSystem((db) => applyTransition(db, p.id, "return_requested", "customer", buyer, { reason: "Wrong part" }, undefined, buyer.id));
    await expect(ask()).rejects.toThrow(/window/);
    await asSystem((db) => writeSettings(db, { returnWindowDays: null })); await ask();
  });
});

describe("online payments (gateway replies are stubbed)", () => {
  const gateway = (reply: (path: string, body: Record<string, unknown> | null) => object) => vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => Response.json(reply(new URL(url).pathname, init.body ? JSON.parse(String(init.body)) : null))));
  const start = async (ref: string) => { await put(buyer, sellers[0].offer); const o = await order(buyer, "razorpay"); let sent: Record<string, unknown> | null = null; gateway((_, b) => { sent = b; return { id: ref }; }); await startPayment(o.id, buyer.id); return { o, sent: sent as unknown as { amount: number } }; };
  it("hides an unpaid order from the seller and confirms it only after verification", async () => {
    const { o, sent } = await start("order_A"); expect(sent.amount).toBe(15000);
    expect((await asActor(as(sellers[0].u, "seller", sellers[0].id), (db) => db.run(sql`SELECT 1 FROM seller_orders WHERE order_id = ${o.id}`))).rowCount).toBe(0);
    await expect(verifyPayment({ providerOrderId: "order_A", paymentId: "pay_A", signature: "f".repeat(64) }, buyer.id)).rejects.toThrow(/could not be verified/);
    gateway(() => ({ order_id: "order_A", amount: 15000, currency: "INR", status: "captured" }));
    const good = { providerOrderId: "order_A", paymentId: "pay_A", signature: hmacHex("unit-secret", "order_A|pay_A") };
    await expect(verifyPayment(good, other.id)).rejects.toThrow(/does not match/);
    expect(await verifyPayment(good, buyer.id)).toBe(o.id); expect(await verifyPayment(good, buyer.id)).toBe(o.id);
    expect((await partsOf(o.id))[0].status).toBe("new");
  });
  it("rejects a short payment", async () => { await start("order_B"); await expect(asSystem((db) => capture(db, "order_B", "pay_B", 100, "INR"))).rejects.toThrow(/amount/); });
  it("checks webhook signatures", async () => {
    const { o } = await start("order_C"), raw = JSON.stringify({ event: "payment.captured", payload: { payment: { entity: { id: "pay_C", order_id: "order_C", amount: 15000, currency: "INR" } } } });
    expect(await handleWebhook(raw, "bad")).toBe(401); expect((await partsOf(o.id))[0].status).toBe("awaiting_payment");
    expect(await handleWebhook(raw, hmacHex("hook-secret", raw))).toBe(200); expect((await partsOf(o.id))[0].status).toBe("new");
  });
  it("releases stock when payment never arrives, and refunds one that arrives late", async () => {
    const before = await stock(sellers[0].offer), { o } = await start("order_D");
    await asSystem((db) => db.run(sql`UPDATE orders SET payment_due_at = now() - interval '1 minute' WHERE id = ${o.id}`));
    await expireUnpaidOrders(); expect((await stock(sellers[0].offer)).reserved).toBe(before.reserved);
    await asSystem((db) => capture(db, "order_D", "pay_D", 15000, "INR"));
    const f = await asSystem((db) => db.one<{ id: string; amount_paise: number; status: string }>(sql`SELECT id, amount_paise, status FROM refunds WHERE order_id = ${o.id}`)); expect(f).toMatchObject({ amount_paise: 15000, status: "requested" });
    // A refund that already reached the gateway is adopted, not sent a second time.
    const posts: string[] = []; gateway((path, body) => { if (body) posts.push(path); return { items: [{ id: "rfnd_1", status: "processed", notes: { refund_id: f.id } }] }; });
    await processRefund(f.id, admin, null); expect(posts).toEqual([]);
    await expect(processRefund(f.id, admin, null)).rejects.toThrow(/already been handled/);
  });
});

describe("shared projects", () => {
  const details = { title: "Air monitor", summary: "Measures the air in a room.", description: "The sensor is read once a minute and the value is stored.", makerName: "Other", price: 250000, stock: 3 };
  const onSale = (slug: string) => asSystem((db) => db.one<{ id: string; status: string; offer: string; images: number }>(sql`SELECT p.id, p.status, sp.id AS offer, (SELECT count(*) FROM product_images g WHERE g.product_id = p.id) AS images FROM products p JOIN seller_products sp ON sp.product_id = p.id WHERE p.slug = ${slug} AND p.kind = ${"project"}`));
  const part = (projectId: string, slug: string, n: number, group = "A") => asActor(as(maker()), (db) => db.run(sql`INSERT INTO bom_items (project_id, product_id, quantity, group_name, notes) SELECT ${projectId}, id, ${n}, ${group}, ${"private note"} FROM products WHERE slug = ${slug}`));
  const row = (projectId: string) => asSystem((db) => db.one<{ id: string; slug: string; status: string; revision: number }>(sql`SELECT id, slug, status, revision FROM shared_projects WHERE project_id = ${projectId}`));
  const share = (u: U, projectId: string, key: string | null = "product/a.webp") => asActor(as(u), (db) => shareProject(db, u.id, { ...details, projectId }, key));
  const decide = (id: string, revision: number, to: "approved" | "rejected" | "removed", note: string | null = null) => asActor(as(admin, "admin"), (db) => reviewShared(db, id, revision, to, note, admin));
  const maker = () => sellers[1].u;
  let projectId: string;
  beforeAll(async () => { projectId = (await asActor(as(maker()), (db) => db.one<{ id: string }>(sql`INSERT INTO projects (user_id, name) VALUES (${maker().id}, ${"Air"}) RETURNING id`))).id; });

  it("needs parts, a photo and the owner", async () => {
    await expect(share(maker(), projectId)).rejects.toThrow(/at least one component/);
    await part(projectId, "bosch-bme280", 1); await part(projectId, "bosch-bme280", 1, "B"); await part(projectId, "ti-ina219", 1);
    await expect(share(maker(), projectId, null)).rejects.toThrow(/photo/); await expect(share(buyer, projectId)).rejects.toThrow(/not found/);
    await expect(asActor(as(maker()), (db) => shareProject(db, maker().id, { ...details, price: null, projectId }, "product/a.webp"))).rejects.toThrow(/Set a price/);
  });
  it("stays hidden until an administrator approves it, and a maker cannot approve", async () => {
    await share(maker(), projectId); const s = await row(projectId);
    expect(await asPublic(approvedProjects)).toEqual([]); expect((await asPublic((db) => db.run(sql`SELECT * FROM shared_projects`))).rowCount).toBe(0); expect((await asPublic((db) => db.run(sql`SELECT * FROM shared_project_parts`))).rowCount).toBe(0);
    await expect(asActor(as(maker()), (db) => db.run(sql`UPDATE shared_projects SET status = ${"approved"} WHERE id = ${s.id}`))).rejects.toThrow(/row-level security/);
    expect((await asActor(as(buyer), (db) => db.run(sql`DELETE FROM shared_projects`))).rowCount).toBe(0);
    await decide(s.id, s.revision, "approved"); const pub = await asPublic((db) => approvedProject(db, s.slug)); expect(pub).toMatchObject({ title: "Air monitor", parts: 2 }); expect(JSON.stringify(pub)).not.toContain("private note");
    expect((await asPublic((db) => db.run(sql`SELECT * FROM projects`))).rowCount).toBe(0);
  });
  it("is hidden while the seller is suspended", async () => {
    const set = (to: "suspended" | "approved") => asSystem((db) => decideSeller(db, sellers[1].id, to, "Test", admin));
    await set("suspended"); expect(await asPublic(approvedProjects)).toEqual([]); await set("approved"); expect(await asPublic(approvedProjects)).toHaveLength(1);
  });
  it("is bought as one item at the seller's price", async () => {
    const { slug } = await row(projectId), sale = await onSale(slug); expect(sale).toMatchObject({ status: "approved", images: 1 });
    expect((await asPublic(approvedProjects))[0]).toMatchObject({ price: 250000, available: 3 });
    await asSystem((db) => db.run(sql`DELETE FROM cart_items`)); await expect(put(other, sale.offer, 4)).rejects.toThrow(/Only 3 in stock/); await put(other, sale.offer); const o = await order(other);
    expect(await asSystem((db) => db.many(sql`SELECT product_name, quantity, unit_price_paise, seller_id FROM order_items WHERE order_id = ${o.id}`))).toEqual([{ product_name: "Air monitor", quantity: 1, unit_price_paise: 250000, seller_id: sellers[1].id }]);
    expect(await stock(sale.offer)).toEqual({ quantity: 3, reserved: 1 });
  });
  it("stays out of the parts catalogue", async () => {
    for (const q of ["Air monitor", undefined]) { const r = await asPublic((db) => searchCatalogue(db, { q, manufacturer: [], specs: {}, sort: "relevance", page: 1 })); expect(r.items.map((i) => i.name)).not.toContain("Air monitor"); expect(JSON.stringify(r.facets)).not.toContain("Seller project"); }
  });
  it("goes offline when changed, and approval covers only what was reviewed", async () => {
    const before = await row(projectId); expect(await share(maker(), projectId, "product/b.webp")).toBe("product/a.webp"); const s = await row(projectId);
    expect(s).toMatchObject({ slug: before.slug, status: "pending", revision: before.revision + 1 }); expect(await asPublic(approvedProjects)).toEqual([]);
    await expect(decide(s.id, before.revision, "approved")).rejects.toThrow(/changed this project/); await expect(decide(s.id, s.revision, "rejected")).rejects.toThrow(/reason/);
    const sale = await onSale(s.slug); expect(sale).toMatchObject({ status: "draft", images: 0 }); await expect(put(other, sale.offer)).rejects.toThrow(/no longer available/);
    await decide(s.id, s.revision, "rejected", "Add wiring details."); expect((await row(projectId)).status).toBe("rejected");
    await share(maker(), projectId, null); const again = await row(projectId); await decide(again.id, again.revision, "approved"); expect(await onSale(s.slug)).toEqual({ ...sale, status: "approved", images: 1 }); expect(await stock(sale.offer)).toEqual({ quantity: 3, reserved: 1 });
  });
  it("disappears with the private project", async () => { await asActor(as(maker()), (db) => db.run(sql`DELETE FROM projects WHERE id = ${projectId}`)); expect((await asSystem((db) => db.run(sql`SELECT * FROM shared_projects`))).rowCount).toBe(0); expect(await asSystem((db) => db.many(sql`SELECT status FROM products WHERE kind = ${"project"}`))).toEqual([{ status: "removed" }]); });
});

describe("offers", () => {
  const day = (n: number) => new Date(Date.now() + n * 86400_000), s = () => sellers[0], me = () => as(s().u, "seller", s().id);
  const change = (fn: Parameters<typeof changeOffer>[2]) => changeOffer(me(), s().offer, fn);
  const deal = (price: number, ends = day(5)) => change((db) => setDeal(db, s().id, s().offer, price, ends));
  const price = (n: number) => change((db) => db.run(sql`UPDATE seller_products SET price_paise = ${n} WHERE id = ${s().offer}`));
  const now = () => asPublic((db) => db.one<{ one: number; ten: number; was: number | null; bulk: number | null; low: number }>(sql`SELECT unit_price(sp, 1) AS one, unit_price(sp, 10) AS ten, sp.deal_was_paise AS was, sp.bulk_min AS bulk, lowest_price(sp.id) AS low FROM seller_products sp WHERE id = ${s().offer}`));
  const age = (days: number) => asSystem((db) => db.run(sql`SELECT 1`)).then(async () => { const { ownerClient } = await import("../../scripts/lib.mjs"); const c = await ownerClient(); await c.query("UPDATE price_history SET starts_at = starts_at - make_interval(days => $2), ends_at = ends_at - make_interval(days => $2) WHERE seller_product_id = $1", [s().offer, days]); await c.end(); });
  const alerts = (u: U) => asActor(as(u), (db) => db.many<{ title: string; body: string }>(sql`SELECT title, body FROM notifications WHERE user_id = ${u.id} AND href = '/products/bosch-bme280'`));
  beforeAll(async () => {
    await asSystem(async (db) => { await db.run(sql`DELETE FROM cart_items`); await db.run(sql`UPDATE inventory SET quantity = 100, reserved = 0 WHERE seller_product_id = ${s().offer}`); });
    await asActor(as(other), async (db) => { const w = await db.one<{ id: string }>(sql`INSERT INTO wishlists (user_id) VALUES (${other.id}) RETURNING id`); await db.run(sql`INSERT INTO wishlist_items (wishlist_id, product_id) SELECT ${w.id}, id FROM products WHERE slug = 'bosch-bme280'`); });
  });
  it("needs a listing that has been on sale for a week", async () => { await expect(deal(9000)).rejects.toThrow(/7 days/); await age(20); });
  it("refuses a price that is not a real saving, and offers without an end", async () => {
    await expect(deal(10000)).rejects.toThrow(/below ₹100\.00/); await expect(deal(9000, day(31))).rejects.toThrow(/30 days/); await expect(deal(9000, day(-1))).rejects.toThrow(/30 days/);
    // Raising the price first does not help: the earlier price still counts.
    await price(20000); await expect(deal(11000)).rejects.toThrow(/below ₹100\.00/); await price(10000);
  });
  it("charges the offer price, shows the honest earlier price and tells people who saved it", async () => {
    await deal(9000); expect(await now()).toMatchObject({ one: 9000, was: 10000, low: 9000 });
    const card = (await asPublic((db) => onOffer(db, 9)))[0]; expect(card).toMatchObject({ slug: "bosch-bme280", best: { price: 9000, was: 10000 } }); expect(card.best!.ends).toBeTruthy();
    expect(await alerts(other)).toEqual([{ title: expect.stringMatching(/^Price drop/), body: "It now costs ₹90.00. It was ₹100.00." }]); expect(await alerts(buyer)).toEqual([]);
    await put(buyer, s().offer, 2); const q = await asActor(as(buyer), (db) => quoteCart(db, as(buyer))); expect(q).toMatchObject({ subtotal: 18000, saved: 2000 });
    const o = await order(buyer); expect(await asSystem((db) => db.one(sql`SELECT unit_price_paise AS p, line_total_paise AS t FROM order_items WHERE order_id = ${o.id}`))).toEqual({ p: 9000, t: 18000 });
  });
  it("does not restart the same offer again and again", async () => { await change((db) => endDeal(db, s().id, s().offer)); expect((await now()).one).toBe(10000); await expect(deal(9000)).rejects.toThrow(/below ₹90\.00/); await age(31); await deal(9000); expect((await now()).was).toBe(10000); });
  it("ends the offer when the normal price falls to it, and lowers the crossed-out price with it", async () => { await price(9500); expect(await now()).toMatchObject({ one: 9000, was: 9500 }); await price(8800); expect(await now()).toMatchObject({ one: 8800, was: null }); });
  it("stops by itself at the end date", async () => {
    await deal(8000); const { ownerClient } = await import("../../scripts/lib.mjs"), c = await ownerClient();
    await c.query("ALTER TABLE seller_products DISABLE TRIGGER USER"); await c.query("UPDATE seller_products SET deal_ends_at = now() - interval '1 second' WHERE id = $1", [s().offer]); await c.query("ALTER TABLE seller_products ENABLE TRIGGER USER"); await c.end();
    expect((await now()).one).toBe(8800); expect(await asPublic((db) => onOffer(db, 9))).toEqual([]); await price(10000); expect((await now()).was).toBeNull();
  });
  it("applies a quantity price from the chosen number up", async () => {
    await expect(change((db) => setBulk(db, s().id, s().offer, 10, 10000))).rejects.toThrow(/below your normal price/); await change((db) => setBulk(db, s().id, s().offer, 10, 7000));
    expect(await now()).toMatchObject({ one: 10000, ten: 7000 }); await put(buyer, s().offer, 9);
    const total = () => asActor(as(buyer), (db) => quoteCart(db, as(buyer))); expect(await total()).toMatchObject({ subtotal: 90000, saved: 0 }); await put(buyer, s().offer, 1); expect(await total()).toMatchObject({ subtotal: 70000, saved: 30000 });
    await price(6000); expect(await now()).toMatchObject({ ten: 6000, bulk: null }); await asSystem((db) => db.run(sql`DELETE FROM cart_items`));
  });
  it("tells people who saved it when it is back in stock", async () => {
    const set = (n: number) => change((db) => db.run(sql`UPDATE inventory SET quantity = ${n}, reserved = 0 WHERE seller_product_id = ${s().offer}`));
    await set(0); await set(5); expect(await alerts(other)).toEqual([{ title: expect.stringMatching(/^Back in stock/), body: "You can buy it again, from ₹60.00." }]);
  });
  it("lets nobody change another seller's offers or the price history", async () => {
    await expect(asActor(as(sellers[1].u, "seller", sellers[1].id), (db) => setBulk(db, sellers[1].id, s().offer, 5, 100))).rejects.toThrow(/not found/);
    for (const q of [sql`UPDATE price_history SET price_paise = 1`, sql`DELETE FROM price_history`]) expect((await asActor(me(), (db) => db.run(q))).rowCount).toBe(0);
    await expect(asActor(me(), (db) => db.run(sql`INSERT INTO price_history (seller_product_id, kind, price_paise) VALUES (${s().offer}, 'price', 99999)`))).rejects.toThrow(/row-level security/);
  });
});

describe("paused shop", () => {
  it("refuses new orders on the server, keeps the cart and takes orders again", async () => {
    await asSystem(async (db) => { await db.run(sql`UPDATE inventory SET quantity = 10, reserved = 0 WHERE seller_product_id = ${sellers[0].offer}`); await writeSettings(db, { ordersOpen: false, closedMessage: "Closed for a day." }); });
    await put(buyer, sellers[0].offer); await expect(order(buyer)).rejects.toThrow("Closed for a day."); expect((await stock(sellers[0].offer)).reserved).toBe(0);
    await asSystem((db) => writeSettings(db, { ordersOpen: true })); expect((await order(buyer)).id).toBeTruthy();
  });
});

describe("uploads", () => {
  it("rejects files whose content does not match", async () => {
    await expect(savePrivateFile(new File(["<script>alert(1)</script>"], "gst.pdf", { type: "application/pdf" }))).rejects.toThrow(/must be/);
    await expect(saveProductImage(new File(["not an image"], "a.png", { type: "image/png" }))).rejects.toThrow(/not a JPG/);
    await expect(savePrivateFile(new File([new Uint8Array(6 * 1024 * 1024)], "big.pdf"))).rejects.toThrow(/larger/);
  });
  it("stores a valid PDF under a generated name", async () => { const f = await savePrivateFile(new File(["%PDF-1.4 test"], "../../etc/x.pdf")); expect(f.key).toMatch(/^private\/[0-9a-f-]{36}\.pdf$/); expect(f.name).not.toContain("/"); });
});
