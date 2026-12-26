import { readFileSync } from "node:fs";
import { type Browser, expect, type Page, test } from "@playwright/test";
import sharp from "sharp";

test.describe.configure({ mode: "serial" });
const PASS = "a-long-password-1";
let buyer: Page, seller: Page, admin: Page;
const watch = (p: Page) => { p.on("pageerror", (e) => { throw e; }); p.on("console", (m) => { if (m.type() === "error" && !/404|Failed to load resource/.test(m.text())) throw new Error(`Console error on ${p.url()}: ${m.text()}`); }); p.on("dialog", (d) => d.accept()); return p; };
const open = async (b: Browser) => watch(await (await b.newContext()).newPage());
const login = async (p: Page, email: string, password: string) => { await p.goto("/login"); await p.getByLabel("Email").fill(email); await p.getByLabel("Password").fill(password); await p.getByRole("main").getByRole("button", { name: "Log in" }).click(); await p.waitForURL("**/account"); };
const register = async (p: Page, name: string, email: string) => { await p.goto("/register"); await p.getByLabel("Full name").fill(name); await p.getByLabel("Email").fill(email); await p.getByLabel(/^Password/).fill(PASS); await p.getByRole("button", { name: "Create account" }).click(); await p.waitForURL("**/account"); };
const mailLink = async (path: string) => { let m: RegExpMatchArray | undefined; await expect.poll(() => (m = [...readFileSync(".data/e2e.log", "utf8").matchAll(new RegExp(`${path}\\?token=[\\w-]+`, "g"))].at(-1))).toBeTruthy(); return m![0]; };
const pdf = { name: "gst-certificate.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\n%%EOF") };

test.beforeAll(async ({ browser }) => { buyer = await open(browser); seller = await open(browser); admin = await open(browser); });

test("customer registers, confirms email, logs out and in", async () => {
  await register(buyer, "Asha Buyer", "buyer@e2e.example");
  await expect(buyer.getByText("is not confirmed yet")).toBeVisible();
  await buyer.goto(await mailLink("/verify-email")); await buyer.getByRole("button", { name: "Confirm email address" }).click(); await expect(buyer.getByText("Email confirmed.")).toBeVisible();
  await buyer.goto("/account"); await expect(buyer.getByText("is not confirmed yet")).toHaveCount(0);
  await buyer.getByRole("button", { name: "Log out" }).click(); await buyer.waitForURL("/");
  await buyer.goto("/account/orders"); await expect(buyer).toHaveURL(/\/login\?next=/);
  await login(buyer, "buyer@e2e.example", PASS);
});
test("wrong password is refused and the form keeps the email", async ({ page }) => {
  await page.goto("/login"); await page.getByLabel("Email").fill("buyer@e2e.example"); await page.getByLabel("Password").fill("nope-nope-nope"); await page.getByRole("main").getByRole("button", { name: "Log in" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText("The email or password is not correct."); await expect(page.getByLabel("Email")).toHaveValue("buyer@e2e.example");
});
test("password reset works end to end", async ({ page }) => {
  await register(page, "Reset Person", "reset@e2e.example"); await page.getByRole("button", { name: "Log out" }).click(); await page.waitForURL("/");
  await page.goto("/forgot-password"); await page.getByLabel("Email").fill("reset@e2e.example"); await page.getByRole("button", { name: "Send reset link" }).click(); await expect(page.getByText("a reset link is on its way")).toBeVisible();
  await page.goto(await mailLink("/reset-password")); await page.getByLabel("New password").fill("brand-new-password"); await page.getByRole("button", { name: "Change password" }).click(); await page.waitForURL("**/login?reset=1");
  await login(page, "reset@e2e.example", "brand-new-password");
});
test("search, filters, sorting and product details", async () => {
  await buyer.goto("/"); await buyer.getByRole("searchbox", { name: "Search products" }).fill("16-bit ADC"); await buyer.getByRole("button", { name: "Search" }).click();
  await expect(buyer.getByRole("heading", { name: /ADS1115/ })).toBeVisible();
  await buyer.goto("/products"); await buyer.getByRole("checkbox", { name: /SPI/ }).check(); await expect(buyer).toHaveURL(/interface=SPI/);
  await buyer.getByRole("radio", { name: /Runs at 3.3 V/ }).check(); await expect(buyer.getByText("7 products", { exact: true })).toBeVisible();
  await expect(buyer.getByLabel("Sort by").locator("option")).toHaveText(["Relevance", "Name", "Recently Added"]);
  await buyer.goto("/products/bosch-bme280"); await expect(buyer.getByText("No seller offers this part yet.")).toBeVisible(); await expect(buyer.getByRole("link", { name: "Open datasheet" })).toHaveAttribute("href", /bosch-sensortec\.com/);
});
test("supplier applies, and a visitor without approval cannot enter the portal", async () => {
  await register(seller, "Sam Seller", "seller@e2e.example"); await seller.goto("/seller/register");
  await seller.getByRole("button", { name: "Send application" }).click(); await expect(seller.getByText("Check the highlighted fields.")).toBeVisible();
  for (const [l, v] of [["Business name", "Deccan Components"], ["GSTIN", "27AAPFU0939F1ZV"], ["Phone number", "98765 43210"], ["Address", "12 SP Road"], ["City", "Bengaluru"], ["PIN code", "560002"]]) await seller.getByRole("main").getByLabel(new RegExp(`^${l}`)).fill(v);
  await seller.getByLabel("Business type").selectOption("Distributor"); await seller.getByLabel("State").selectOption("Karnataka"); await seller.getByRole("checkbox", { name: "Sensors and Modules" }).check(); await seller.getByLabel("Proof of business").setInputFiles(pdf); await seller.getByRole("checkbox", { name: /These details are correct/ }).check();
  await seller.getByRole("button", { name: "Send application" }).click(); await seller.waitForURL("**/seller/verification"); await expect(seller.getByText("Your application is being reviewed")).toBeVisible();
  await seller.goto("/seller/products"); await expect(seller).toHaveURL(/verification/);
  // One request must stay below the host's limit: a large PDF is refused in the browser, and a large photo is made smaller.
  const sent: number[] = []; seller.on("request", (r) => { if (r.method() === "POST") sent.push(Number(r.headers()["content-length"] ?? 0) || (r.postDataBuffer()?.length ?? 0)); });
  const file = seller.locator('input[type="file"]'), add = seller.getByRole("button", { name: "Add document" });
  await file.setInputFiles({ ...pdf, buffer: Buffer.concat([pdf.buffer, Buffer.alloc(5 * 1024 * 1024)]) }); await add.click(); await expect(seller.getByText("The limit is 4 MB for one form")).toBeVisible(); expect(sent).toHaveLength(0);
  const w = 2600, noise = Buffer.from(Uint8Array.from({ length: w * w * 3 }, (_, i) => (i * 7919 + ((i * i) >>> 7)) & 255)), photo = await sharp(noise, { raw: { width: w, height: w, channels: 3 } }).png().toBuffer(); expect(photo.length).toBeGreaterThan(4 * 1024 * 1024);
  await file.setInputFiles({ name: "certificate.png", mimeType: "image/png", buffer: photo }); await add.click(); await expect(seller.getByRole("link", { name: "certificate.jpg" })).toBeVisible(); expect(Math.max(...sent)).toBeLessThan(4.2 * 1024 * 1024);
  // A form opened before the website was updated asks for a reload.
  const old = await seller.context().newPage(); await old.goto("/contact"); await old.route("**/contact", (r) => (r.request().method() === "POST" ? r.continue({ headers: { ...r.request().headers(), "next-action": "00".repeat(21) } }) : r.continue()));
  await old.locator("main form").getByRole("button").last().click(); await expect(old.getByRole("heading", { name: "Please reload this page" })).toBeVisible(); await old.close();
  const res = await seller.goto("/admin"); expect(res!.status()).toBe(404);
});
test("administrator reads the document and approves the seller", async () => {
  await login(admin, "admin@e2e.example", "administrator-pass"); await admin.goto("/admin/verification"); await admin.getByRole("link", { name: "Deccan Components" }).click();
  const href = await admin.getByRole("link", { name: "gst-certificate.pdf" }).getAttribute("href");
  expect((await admin.request.get(href!)).status()).toBe(200); expect((await buyer.request.get(href!)).status()).toBe(404);
  await admin.getByRole("button", { name: "Approve seller" }).click(); await expect(admin.getByRole("main").getByText("Approved", { exact: true }).first()).toBeVisible();
});
test("seller sets delivery and lists an existing product", async () => {
  await seller.goto("/seller/settings"); await seller.getByLabel("Name shown to customers").fill("Standard courier"); await seller.getByLabel(/Charge per order/).fill("60"); await seller.getByRole("button", { name: "Add method" }).click(); await expect(seller.getByRole("heading", { name: "Standard courier" })).toBeVisible();
  await seller.goto("/seller/products/new"); await seller.getByLabel("Product", { exact: true }).selectOption({ label: "BME280, BME280 Humidity, Pressure and Temperature Sensor" }); await seller.getByLabel(/Price per unit/).fill("349.50"); await seller.getByLabel("Stock quantity").fill("12"); await seller.getByLabel(/Low-stock alert/).fill("5");
  await seller.getByRole("button", { name: "Submit for approval" }).click(); await expect(seller.getByText("Sent for approval.")).toBeVisible();
  await buyer.goto("/products/bosch-bme280"); await expect(buyer.getByText("No seller offers this part yet.")).toBeVisible();
});
test("seller submits a new product, and admin approves product and offers", async () => {
  await seller.goto("/seller/products/new?mode=new");
  for (const [l, v] of [["Product name", "Test Fixture Sensor Board"], ["Model number", "TFS-100"], ["Manufacturer", "Fixture Works"], ["Short description", "A sensor board used by the automated tests."], ["Description", "This record exists only inside the test database."]]) await seller.getByLabel(l, { exact: true }).fill(v);
  await seller.getByLabel("Category", { exact: true }).selectOption("Sensors and Modules"); await seller.getByLabel("Specification (optional)").first().selectOption("supply_voltage"); await seller.getByLabel("Value (optional)").first().fill("3.0 V to 5.5 V"); await seller.getByLabel("Minimum (optional)").first().fill("9"); await seller.getByLabel("Maximum (optional)").first().fill("5.5");
  await seller.getByLabel(/Price per unit/).fill("500"); await seller.getByLabel("Stock quantity").fill("3");
  await seller.getByRole("button", { name: "Submit for approval" }).click(); await expect(seller.getByText("The minimum is larger than the maximum.")).toBeVisible(); await expect(seller.getByLabel("Model number")).toHaveValue("TFS-100");
  await seller.getByLabel("Minimum (optional)").first().fill("3"); await seller.getByLabel(/Product photos/).setInputFiles({ name: "p.png", mimeType: "image/png", buffer: await sharp({ create: { width: 800, height: 640, channels: 3, background: "#1769AA" } }).png().toBuffer() });
  await seller.getByRole("button", { name: "Submit for approval" }).click(); await expect(seller.getByText("Sent for approval.")).toBeVisible();
  await admin.goto("/admin/products?status=pending"); await admin.getByRole("link", { name: "Test Fixture Sensor Board" }).click(); await admin.getByRole("button", { name: "Approve product" }).click(); await expect(admin.getByRole("link", { name: "View product page" })).toBeVisible();
  await admin.goto("/admin/products"); for (let n = 2; n > 0; n--) { await expect(admin.getByRole("button", { name: "Approve offer" })).toHaveCount(n); await admin.getByRole("button", { name: "Approve offer" }).first().click(); } await expect(admin.getByRole("button", { name: "Approve offer" })).toHaveCount(0);
  await buyer.goto("/products/fixture-works-tfs-100"); await expect(buyer.getByText("Provided by seller").or(buyer.getByText("provided by a seller")).first()).toBeVisible(); const img = buyer.locator(".gallery .main img"); await expect(img).toBeVisible(); expect(await img.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0);
});
test("guest cart survives login, quantities are limited by stock", async ({ page }) => {
  await page.goto("/products/bosch-bme280"); await expect(page.getByText("₹349.50", { exact: true })).toBeVisible(); await page.getByLabel("Quantity").fill("99"); await page.getByRole("region", { name: "Seller offers" }).getByRole("button", { name: "Add to cart" }).click(); await expect(page.getByText("Only 12 in stock.")).toBeVisible();
  await page.getByLabel("Quantity").fill("2"); await page.getByRole("region", { name: "Seller offers" }).getByRole("button", { name: "Add to cart" }).click(); await expect(page.getByText("Added to your cart.")).toBeVisible();
  await page.goto("/cart"); await expect(page.getByText("₹759.00")).toBeVisible(); await page.getByRole("link", { name: "Continue to checkout" }).click(); await expect(page).toHaveURL(/login/);
  await page.getByLabel("Email").fill("reset@e2e.example"); await page.getByLabel("Password").fill("brand-new-password"); await page.getByRole("main").getByRole("button", { name: "Log in" }).click(); await page.waitForURL("**/checkout"); await expect(page.getByText("has not enabled a payment method yet")).toBeVisible(); await expect(page.getByRole("button", { name: "Place order" })).toBeDisabled();
});
test("wishlist moves to cart, quantity changes, checkout validates and places the order", async () => {
  await admin.goto("/admin/settings"); await admin.getByLabel("Offer cash on delivery").check(); await admin.getByRole("button", { name: "Save settings" }).click(); await expect(admin.getByText("Settings saved.")).toBeVisible();
  await buyer.goto("/products/bosch-bme280"); await buyer.getByRole("button", { name: "Save to wishlist" }).click(); await expect(buyer.getByRole("button", { name: "Remove from wishlist" })).toBeVisible();
  await buyer.goto("/account/wishlist"); await buyer.getByRole("button", { name: "Move to cart" }).click(); await expect(buyer.getByText("Nothing saved yet")).toBeVisible();
  await buyer.goto("/cart"); await buyer.getByLabel("Quantity").fill("3"); await buyer.getByRole("button", { name: "Update" }).click(); await expect(buyer.getByText("₹1,108.50")).toBeVisible();
  await buyer.getByRole("link", { name: "Continue to checkout" }).click(); await buyer.getByRole("button", { name: "Place order" }).click(); await expect(buyer.getByText("Check the highlighted fields.")).toBeVisible();
  for (const [l, v] of [["Mobile number", "9876543210"], ["Recipient's mobile number", "9876543210"], ["House, building and street", "4 Lab Lane"], ["City", "Mysuru"], ["PIN code", "570001"]]) await buyer.getByRole("main").getByLabel(l, { exact: true }).fill(v);
  await buyer.getByLabel("State").selectOption("Karnataka"); await buyer.getByRole("button", { name: "Place order" }).click(); await buyer.waitForURL("**/account/orders/*?placed=1"); await expect(buyer.getByRole("heading", { name: "Order placed" })).toBeVisible();
  await buyer.goto("/account/addresses"); await expect(buyer.getByRole("main").getByText("4 Lab Lane")).toBeVisible();
});
test("Deliver to shows the customer's address and changes it for checkout too", async ({ page }) => {
  await page.goto("/products"); await page.getByText("Add address", { exact: true }).click(); await page.getByRole("link", { name: "Log in to add address" }).click(); await expect(page).toHaveURL(/login\?next=/);
  const to = buyer.locator(".deliver"); await buyer.goto("/"); await expect(to.locator("summary")).toContainText("Mysuru 570001"); await to.locator("summary").click(); await to.getByRole("link", { name: "Add a new address" }).click(); await buyer.waitForURL("**/account/addresses#form");
  const main = buyer.getByRole("main"); for (const [l, v] of [["Label", "College"], ["Mobile number", "9876543210"], ["House, building and street", "9 Campus Road"], ["City", "Hubballi"], ["PIN code", "580031"]]) await main.getByLabel(l, { exact: true }).fill(v);
  await main.getByLabel("State").selectOption("Karnataka"); await main.getByRole("button", { name: "Save address" }).click(); await expect(main.getByText("9 Campus Road")).toBeVisible(); await expect(to.locator("summary")).toContainText("Mysuru 570001");
  await buyer.goto("/products/bosch-bme280"); await buyer.getByRole("button", { name: "Add to cart" }).first().click(); await expect(buyer.getByText("Added to your cart.")).toBeVisible(); await buyer.goto("/checkout"); await expect(main.getByRole("radio", { name: /4 Lab Lane/ })).toBeChecked();
  await to.locator("summary").click(); await to.getByRole("button", { name: /College/ }).click(); await expect(to.locator("summary")).toContainText("Hubballi 580031"); await expect(main.getByRole("radio", { name: /9 Campus Road/ })).toBeChecked();
  await buyer.goto("/cart"); await buyer.getByRole("button", { name: "Remove" }).first().click(); await expect(buyer.getByText("Your cart is empty")).toBeVisible();
});
test("seller processes the order and attaches an invoice only the parties can open", async () => {
  await seller.goto("/seller/orders"); await seller.getByRole("link", { name: /^EH/ }).click(); await expect(seller.getByRole("button", { name: "Mark as shipped" })).toHaveCount(0);
  await seller.getByRole("button", { name: "Accept order" }).click(); await seller.getByRole("button", { name: "Start processing" }).click(); await seller.getByRole("button", { name: "Mark as shipped" }).click(); await expect(seller.getByText("Enter the tracking number.")).toBeVisible();
  await seller.getByLabel("Carrier").fill("India Post"); await seller.getByLabel("Tracking number").fill("EX123"); await seller.getByRole("button", { name: "Mark as shipped" }).click(); await expect(seller.getByRole("button", { name: "Mark as delivered" })).toBeVisible();
  await seller.getByLabel("Invoice number").fill("INV-1"); await seller.getByLabel("Invoice PDF").setInputFiles(pdf); await seller.getByRole("button", { name: "Add invoice" }).click(); const link = seller.getByRole("link", { name: "Invoice INV-1" }); await expect(link).toBeVisible(); const href = (await link.getAttribute("href"))!;
  await seller.getByRole("button", { name: "Mark as delivered" }).click(); await expect(seller.getByText("Nothing to do for this order right now.")).toBeVisible();
  expect((await buyer.request.get(href)).status()).toBe(200); expect((await buyer.context().browser()!.newContext().then((c) => c.request.get(`http://localhost:3100${href}`))).status()).toBe(404);
  await seller.goto("/seller/inventory"); await expect(seller.getByText("9 available, 0 reserved")).toBeVisible(); await seller.goto("/seller"); await expect(seller.getByText("₹1,108.50").first()).toBeVisible();
});
test("buyer reviews and returns; admin records cash and refund", async () => {
  await buyer.goto("/account/orders"); await buyer.getByRole("link", { name: /^EH/ }).click(); await expect(buyer.getByText("tracking number EX123")).toBeVisible();
  await buyer.getByText("Review BME280").click(); await buyer.getByLabel("Rating").selectOption("5"); await buyer.getByLabel("Your review").fill("Works well on my test bench."); await buyer.getByRole("button", { name: "Publish review" }).click(); await expect(buyer.getByText("Review BME280")).toHaveCount(0);
  await admin.goto("/admin/payments"); await admin.getByRole("button", { name: "Record cash received" }).click(); await expect(admin.getByRole("cell", { name: "Paid", exact: true })).toBeVisible();
  await buyer.getByText("Request a return").click(); await buyer.getByLabel("Reason for the return").fill("Ordered the wrong part"); await buyer.getByRole("button", { name: "Send return request" }).click(); await expect(buyer.getByText("Return requested").first()).toBeVisible();
  await seller.goto("/seller/orders"); await seller.getByRole("link", { name: /^EH/ }).click(); await seller.getByRole("button", { name: "Accept return" }).click(); await expect(seller.getByText("Returned").first()).toBeVisible();
  await admin.goto("/admin/refunds"); await admin.getByLabel("Bank transfer reference").fill("UTR42"); await admin.getByRole("button", { name: "Record refund" }).click(); await expect(admin.getByText("Processed", { exact: true })).toBeVisible();
  await buyer.goto("/products/bosch-bme280"); await expect(buyer.getByText("Works well on my test bench.")).toBeVisible(); await admin.goto("/admin/audit"); await expect(admin.getByText("refund.recorded")).toBeVisible();
});
test("a seller sets a quantity price, and a new listing cannot claim a discount", async ({ page }) => {
  await seller.goto("/seller/offers"); await expect(seller.getByText("No listing is ready for a price offer yet.")).toBeVisible();
  await seller.getByLabel("Product", { exact: true }).selectOption({ index: 1 }); await seller.getByLabel("Customer buys at least").fill("5"); await seller.getByLabel(/Price for each one/).fill("400"); await seller.getByRole("button", { name: "Save quantity price" }).click(); await expect(seller.getByText(/must be below your normal price of ₹349.50/).first()).toBeVisible();
  await seller.getByLabel(/Price for each one/).fill("300"); await seller.getByRole("button", { name: "Save quantity price" }).click(); await expect(seller.getByText("Customers who buy 5 or more now pay the lower price.")).toBeVisible();
  await page.goto("/products"); await expect(page.getByText("when you buy 5 or more")).toHaveCount(0); await page.goto("/"); await expect(page.getByText("when you buy 5 or more")).toHaveCount(0); await page.goto("/products/bosch-bme280"); await expect(page.getByText("₹300.00 each when you buy 5 or more")).toBeVisible(); await page.getByRole("button", { name: "Add to cart" }).first().click(); await expect(page.getByText("Added to your cart.")).toBeVisible();
  await page.goto("/cart"); await expect(page.getByText("Buy 5 or more for ₹300.00 each")).toBeVisible(); await page.getByLabel("Quantity").fill("5"); await page.getByRole("button", { name: "Update" }).click(); await expect(page.getByText("You save with offers")).toBeVisible(); await expect(page.getByText("₹247.50")).toBeVisible();
});
test("PC builder checks the fit and keeps the choices in the address", async ({ page }) => {
  await page.goto("/tools/pc-builder"); await page.getByLabel("Processor", { exact: true }).selectOption("amd-ryzen-5-7600"); await page.getByLabel("Motherboard").selectOption("asus-prime-b650em-a-wifi"); await page.getByRole("button", { name: "Check this computer" }).click();
  await expect(page.getByText("Both use socket AM5.")).toBeVisible(); await expect(page.getByText(/^Still missing: memory, power supply, case/)).toBeVisible(); await expect(page).toHaveURL(/cpu=amd-ryzen-5-7600/); await page.reload(); await expect(page.getByLabel("Motherboard")).toHaveValue("asus-prime-b650em-a-wifi");
});
test("comparison, compatibility and BOM export", async () => {
  await buyer.goto("/categories/development-boards"); for (const n of ["Arduino UNO R3", "Raspberry Pi 4"]) { await buyer.getByRole("article").filter({ hasText: n }).getByRole("button", { name: "Compare" }).click(); await expect(buyer.getByRole("article").filter({ hasText: n }).getByRole("button", { name: "Remove from compare" })).toBeVisible(); }
  await buyer.getByRole("link", { name: "Compare now" }).click(); await expect(buyer.locator("tr.diff").first()).toBeVisible(); await expect(buyer.getByText("Unknown", { exact: true }).first()).toBeVisible(); await buyer.getByLabel("Name").fill("Boards"); await buyer.getByRole("button", { name: "Save comparison" }).click(); await expect(buyer.getByRole("heading", { name: "Saved comparisons" })).toBeVisible();
  await buyer.goto("/tools/compatibility"); await buyer.getByLabel("First part").selectOption("arduino-uno-r3"); await buyer.getByLabel("Second part").selectOption("bosch-bme280"); await buyer.getByRole("button", { name: "Check compatibility" }).click(); await expect(buyer.getByRole("heading", { name: "Incompatible" })).toBeVisible(); await expect(buyer.getByText(/level shifter/)).toBeVisible();
  await seller.goto("/seller/projects"); await seller.getByLabel("Project name").fill("Weather station"); await seller.getByRole("button", { name: "Create project" }).click(); await seller.waitForURL(/projects\/[0-9a-f-]{36}/);
  await seller.getByLabel("Component", { exact: true }).selectOption({ label: "BME280, Bosch Sensortec" }); await seller.getByLabel(/^Quantity/).last().fill("2"); await seller.getByLabel(/^Group/).last().fill("Sensors"); await seller.getByRole("button", { name: "Add component" }).click(); await expect(seller.getByRole("heading", { name: "Sensors" })).toBeVisible(); await expect(seller.getByText("₹699.00").first()).toBeVisible();
  const csv = await seller.request.get(`${seller.url()}/export`); expect(await csv.text()).toContain('"BME280"'); expect((await buyer.request.get(`${seller.url()}/export`)).status()).toBe(404);
});
test("a seller sells a project, and it can be bought only after approval", async ({ page }) => {
  await seller.getByLabel("Title").fill("Garden weather station"); await seller.getByLabel("Short summary").fill("Logs temperature and humidity in the garden."); await seller.getByLabel("How it works").fill("The BME280 measures the air every minute.\nA small board stores the readings."); await seller.getByLabel("Price (₹)").fill("2499"); await seller.getByLabel("How many can you sell?").fill("4");
  await seller.getByLabel("Photo of your project").setInputFiles({ name: "w.png", mimeType: "image/png", buffer: await sharp({ create: { width: 900, height: 600, channels: 3, background: "#16794A" } }).png().toBuffer() });
  await seller.getByRole("button", { name: "Send for approval" }).click(); await expect(seller.getByText("Confirm that the project and photo are yours to sell.").first()).toBeVisible(); await expect(seller.getByLabel("Title")).toHaveValue("Garden weather station");
  await seller.getByLabel("Photo of your project").setInputFiles({ name: "w.png", mimeType: "image/png", buffer: await sharp({ create: { width: 900, height: 600, channels: 3, background: "#16794A" } }).png().toBuffer() });
  await seller.getByLabel("This project and photo are mine to sell.").check(); await seller.getByRole("button", { name: "Send for approval" }).click(); await expect(seller.getByText("Waiting for approval.")).toBeVisible();
  await page.goto("/projects"); await expect(page.getByText("No projects yet")).toBeVisible(); await expect(page.getByRole("button", { name: /project/i })).toHaveCount(0); await buyer.goto("/seller/projects"); await expect(buyer).toHaveURL(/become-a-supplier/);
  await admin.goto("/admin/projects"); await expect(admin.getByText("₹2,499.00")).toBeVisible(); await admin.getByRole("button", { name: "Approve project" }).click(); await expect(admin.getByText("No projects are waiting for approval.")).toBeVisible();
  await page.goto("/projects"); await page.getByRole("link", { name: "Garden weather station" }).click(); await expect(page.getByRole("heading", { name: "Garden weather station" })).toBeVisible(); await expect(page.getByText("Sensors", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /part/i })).toHaveCount(0); await page.getByRole("button", { name: "Add to cart" }).click(); await expect(page.getByText("Added to your cart.")).toBeVisible();
  await page.goto("/cart"); await expect(page.getByLabel("Quantity")).toHaveValue("1"); await page.getByRole("main").getByRole("link", { name: "Garden weather station" }).click(); await expect(page).toHaveURL(/projects\/shared\/garden-weather-station/);
  await page.goto("/search?q=garden+weather+station"); await expect(page.getByRole("article").filter({ hasText: "Garden weather station" })).toHaveCount(0);
});
test("the administrator controls the shop's home page, menu, banner and orders", async ({ page }) => {
  const heading = (name: string) => page.getByRole("heading", { name, exact: true });
  await page.goto("/"); await expect(heading("Featured manufacturers")).toBeVisible(); await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Compare" })).toBeVisible();
  await admin.goto("/admin/shop"); await admin.getByRole("button", { name: "Hide Featured manufacturers" }).click(); await expect(admin.getByRole("button", { name: "Show Featured manufacturers" })).toBeVisible();
  await admin.getByRole("button", { name: "Move down What you get on every product" }).click(); await expect(admin.getByRole("listitem").filter({ hasText: "Shop by category" }).getByRole("button", { name: /^Move down/ })).toBeVisible();
  await admin.getByLabel("Heading").fill("Parts for your next idea"); await admin.getByLabel("Use your own photo").setInputFiles({ name: "a.txt", mimeType: "image/png", buffer: Buffer.from("no") }); await admin.getByRole("button", { name: "Save banner" }).click(); await expect(admin.getByText("a.txt is not a JPG, PNG or WebP image.")).toBeVisible();
  await admin.getByLabel("Use your own photo").setInputFiles("public/parts/hero-photo-light.webp"); await admin.getByRole("button", { name: "Save banner" }).click(); await expect(admin.getByText("Banner saved.")).toBeVisible();
  await admin.getByLabel("Compare", { exact: true }).uncheck(); await admin.getByLabel("Text in the top line").fill("Hello from the owner"); await admin.getByRole("button", { name: "Save menu" }).click(); await expect(admin.getByText("Menu saved.")).toBeVisible();
  await admin.getByLabel("Message while orders are paused").fill("Back on Monday."); await admin.getByLabel("Take new orders").uncheck(); await admin.getByRole("button", { name: "Save orders setting" }).click(); await expect(admin.getByText("Saved. New orders are paused.")).toBeVisible();
  await page.goto("/"); await expect(heading("Parts for your next idea")).toBeVisible(); await expect(heading("Featured manufacturers")).toHaveCount(0); await expect(page.getByText("Hello from the owner")).toBeVisible(); await expect(page.getByText("Back on Monday.")).toBeVisible(); await expect(page.locator(".hero img")).toHaveAttribute("src", /media/); await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Compare" })).toHaveCount(0);
  expect(await page.evaluate(() => document.querySelector(".cats")!.getBoundingClientRect().top < document.querySelector(".trust")!.getBoundingClientRect().top)).toBe(true);
  await page.goto("/products/bosch-bme280"); await page.getByRole("button", { name: "Add to cart" }).first().click(); await expect(page.getByText("Added to your cart.")).toBeVisible(); await page.goto("/cart"); await expect(page.getByText("You can order when the shop opens again. Your cart is kept.")).toBeVisible(); await expect(page.getByRole("link", { name: "Continue to checkout" })).toHaveCount(0);
  await admin.getByLabel("Take new orders").check(); await admin.getByRole("button", { name: "Save orders setting" }).click(); await expect(admin.getByText("Saved. The shop takes new orders.")).toBeVisible(); await page.reload(); await expect(page.getByRole("link", { name: "Continue to checkout" })).toBeVisible();
  await admin.getByRole("button", { name: "Go back to the original photo" }).click(); await expect(admin.getByLabel("Use your own photo")).toBeVisible();
  await admin.getByLabel("Compare", { exact: true }).check(); await admin.getByRole("button", { name: "Save menu" }).click(); await expect(admin.getByText("Menu saved.")).toBeVisible();
});
test("themes switch and persist", async () => { await buyer.goto("/"); await buyer.getByRole("button", { name: "Dark" }).click(); await expect(buyer.locator("html")).toHaveAttribute("data-theme", "dark"); await buyer.waitForTimeout(400); await buyer.reload(); await expect(buyer.locator("html")).toHaveAttribute("data-theme", "dark"); expect(await buyer.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe("rgb(16, 22, 31)"); await buyer.getByRole("button", { name: "Light" }).click(); });
test("suspending a seller closes the portal and hides offers", async () => {
  await admin.goto("/admin/sellers"); await admin.getByRole("link", { name: "Deccan Components" }).click(); await admin.getByLabel("Reason").fill("Test"); await admin.getByRole("button", { name: "Suspend seller" }).click(); await expect(admin.getByRole("button", { name: "Restore seller" })).toBeVisible();
  await seller.goto("/seller"); await expect(seller.getByText("Your account is suspended")).toBeVisible(); await buyer.goto("/products/bosch-bme280"); await expect(buyer.getByText("No seller offers this part yet.")).toBeVisible();
  await admin.getByRole("button", { name: "Restore seller" }).click(); await expect(admin.getByRole("button", { name: "Suspend seller" })).toBeVisible();
});

const WIDTHS = [1920, 1440, 1366, 1024, 768, 390, 360];
const PUBLIC = ["/", "/products", "/products/bosch-bme280", "/search?q=sensor", "/categories", "/compare", "/tools", "/tools/compatibility?a=arduino-uno-r3&b=bosch-bme280", "/tools/pc-builder?cpu=amd-ryzen-5-7600&board=asus-prime-b650em-a-wifi", "/resources", "/become-a-supplier", "/contact", "/about", "/privacy", "/best-sellers", "/new-arrivals", "/projects", "/sellers/deccan-components"];
const check = async (p: Page, paths: string[]) => { for (const path of paths) { const res = await p.goto(path); expect(res!.status(), path).toBe(200); for (const width of WIDTHS) { await p.setViewportSize({ width, height: 900 }); expect.soft(await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${path} at ${width}px`).toBeLessThanOrEqual(0); } } await p.setViewportSize({ width: 1366, height: 900 }); };
test("the top bar stays in view while the page scrolls, and its menu fits the screen", async ({ page }) => {
  for (const [width, height, top] of [[1366, 650, 0], [390, 844, -35]]) {
    await page.setViewportSize({ width, height }); await page.goto("/"); await page.evaluate(() => scrollTo(0, 900));
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(300);
    expect(Math.round((await page.locator(".site-head").boundingBox())!.y)).toBe(top);
    await page.getByText("Shop by Categories").click(); const menu = (await page.locator(".subnav .pop").boundingBox())!;
    expect(menu.y + menu.height).toBeLessThanOrEqual(height);
  }
});
test("no page overflows sideways at any supported width", async () => {
  test.setTimeout(240_000);
  await check(buyer, [...PUBLIC, "/account", "/account/orders", "/account/wishlist", "/account/addresses", "/account/profile", "/account/settings", "/account/notifications", "/cart"]);
  await buyer.goto("/projects"); await check(buyer, [(await buyer.getByRole("link", { name: "Garden weather station" }).getAttribute("href"))!]); await seller.goto("/seller/projects"); await check(seller, [(await seller.getByRole("link", { name: "Weather station" }).getAttribute("href"))!]); await buyer.goto("/account/orders"); await check(buyer, [(await buyer.getByRole("link", { name: /^EH/ }).getAttribute("href"))!]);
  await check(seller, ["/seller", "/seller/orders", "/seller/projects", "/seller/products", "/seller/products/new", "/seller/products/new?mode=new", "/seller/inventory", "/seller/pricing", "/seller/offers", "/seller/analytics", "/seller/reports", "/seller/payouts", "/seller/store", "/seller/settings", "/seller/verification"]);
  await check(admin, ["/admin", "/admin/verification", "/admin/sellers", "/admin/customers", "/admin/products", "/admin/products/new", "/admin/categories", "/admin/projects", "/admin/projects?status=approved", "/admin/orders", "/admin/payments", "/admin/refunds", "/admin/commission", "/admin/reports", "/admin/content", "/admin/content?tab=resources", "/admin/content?tab=messages", "/admin/content?tab=reviews", "/admin/shop", "/admin/settings", "/admin/audit"]);
});
test("every internal link resolves", async () => {
  test.setTimeout(240_000);
  const seen = new Set<string>();
  for (const [p, starts] of [[buyer, ["/", "/account"]], [seller, ["/seller"]], [admin, ["/admin"]]] as const) {
    const queue: string[] = [...starts];
    while (queue.length && seen.size < 260) {
      const path = queue.shift()!; if (seen.has(path)) continue; seen.add(path);
      const res = await p.request.get(path); expect(res.status(), path).toBe(200); if (!(res.headers()["content-type"] ?? "").includes("html")) continue;
      for (const [, h] of (await res.text()).matchAll(/<a [^>]*?href="(\/[^"#]*)/g)) { const href = h.replace(/&amp;/g, "&"); if (!/[?&](sort|page|before|days|interface|package|wireless|function|processor|resolution|output_voltage|volts|manufacturer)=/.test(href) && !seen.has(href)) queue.push(href); }
    }
  }
  expect(seen.size).toBeGreaterThan(60);
});
