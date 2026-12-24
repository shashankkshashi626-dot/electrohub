import { isLoginPage, loginPath } from "@/lib/login-path";
import { otherSite, siteLink, siteOfHost } from "@/lib/sites";
import { describe, expect, it } from "vitest";
import { commission, lineAmounts, sellerTotals } from "@/lib/pricing";
import { allowedTransitions, canTransition } from "@/lib/order-state";
import { isGstin, normalisePhone } from "@/lib/india";
import { rupeesToPaise } from "@/lib/format";
import { offered, ONLINE_METHODS, windowConfig } from "@/lib/payments";
import { toCsv } from "@/lib/csv";
import { searchTerms } from "@/lib/search-text.mjs";
import { checkCompatibility, type Part } from "@/lib/compat";
import { changeLayout, homeLayout, SECTION_KEYS, type Section } from "@/lib/storefront";
import { type Build, checkBuild, missing, slotOf } from "@/lib/pc-build";
import { products } from "../../db/seed/catalogue.mjs";

describe("PC builder", () => {
  type Seed = { slug: string; name: string; specs: [string, string, { options?: string[] }?][] };
  const part = (slug: string, change: Record<string, { text?: string; options?: string[] }> = {}) => { const p = (products as unknown as Seed[]).find((x) => x.slug === slug)!; return { name: p.name, specs: p.specs.map(([key, text, o]) => ({ key, text, options: o?.options ?? [], ...change[key] })) }; };
  const full = (): Build => ({ cpu: part("amd-ryzen-5-7600"), board: part("asus-prime-b650em-a-wifi"), memory: part("kingston-fury-beast-ddr5-16gb"), gpu: part("asus-dual-rtx-4060-oc"), ssd: part("samsung-990-2tb"), hdd: part("seagate-barracuda-2tb"), psu: part("corsair-rm750e"), case: part("fractal-pop-air-rgb"), cooler: part("cooler-master-hyper-212-black"), fan: part("arctic-p12-pwm-pst") });
  const verdict = (b: Build, topic: string, n = 1) => checkBuild(b, n).find((f) => f.topic === topic)?.verdict;
  it("puts every computer part in its place, and nothing else", () => {
    for (const [slot, p] of Object.entries(full())) expect(slotOf(p.specs), slot).toBe(slot);
    for (const slug of ["arduino-uno-r3", "raspberry-pi-rp2040", "logitech-m185", "benq-gw2490"]) expect(slotOf(part(slug).specs), slug).toBeNull();
  });
  it("accepts a computer whose parts fit", () => { expect(checkBuild(full(), 2).filter((f) => f.verdict !== "compatible")).toEqual([]); expect(checkBuild(full(), 2)).toHaveLength(9); expect(missing(full())).toEqual([]); });
  it.each<[string, Build]>([
    ["Processor and motherboard", { cpu: part("amd-ryzen-5-7600", { socket: { options: ["AM4"] } }) }],
    ["Memory", { memory: part("kingston-fury-beast-ddr5-16gb", { speed: { text: "DDR4-3200" } }) }],
    ["Motherboard and case", { board: part("asus-prime-b650em-a-wifi", { form_factor: { options: ["E-ATX"] } }) }],
    ["Graphics card and case", { gpu: part("asus-dual-rtx-4060-oc", { dimensions: { text: "410 × 120 × 50 mm" } }) }],
    ["Power", { psu: part("corsair-rm750e", { power_rating: { text: "450 W continuous" } }) }],
    ["Cooler socket", { cooler: part("cooler-master-hyper-212-black", { socket: { options: ["LGA 1700"] } }) }],
  ])("finds a problem: %s", (topic, change) => expect(verdict({ ...full(), ...change }, topic)).toBe("incompatible"));
  it("counts memory slots", () => expect(verdict(full(), "Memory", 5)).toBe("incompatible"));
  it("never calls an undocumented value a fit", () => { const b = full(); b.case = { name: "x", specs: [] }; b.psu = { name: "y", specs: [] }; for (const t of ["Motherboard and case", "Graphics card and case", "Cooler and case", "Power"]) expect(verdict(b, t), t).toBe("verify"); });
  it("says what is still missing", () => { expect(missing({ cpu: part("amd-ryzen-5-7600") })).toEqual(["motherboard", "memory", "power supply", "case", "a drive for storage"]); expect(verdict({ cpu: part("amd-ryzen-5-7600") }, "Cooling")).toBe("verify"); });
});

describe("home page layout", () => {
  const keys = (s: Section[]) => s.map((x) => x.key);
  it("shows every section in the usual order until something is saved", () => { expect(keys(homeLayout([]))).toEqual(SECTION_KEYS); expect(homeLayout([]).every((s) => s.shown)).toBe(true); });
  it("moves, hides and shows", () => {
    expect(keys(changeLayout([], "trust", "up")).slice(0, 2)).toEqual(["trust", "offers"]); expect(keys(changeLayout([], "offers", "down")).slice(0, 2)).toEqual(["trust", "offers"]);
    expect(keys(changeLayout([], "offers", "up"))).toEqual(SECTION_KEYS); expect(keys(changeLayout([], "sell", "down"))).toEqual(SECTION_KEYS);
    const hidden = changeLayout([], "makers", "hide"); expect(hidden.filter((s) => !s.shown)).toEqual([{ key: "makers", shown: false }]); expect(changeLayout(hidden, "makers", "show").every((s) => s.shown)).toBe(true);
  });
  it("copes with old, unknown and repeated entries", () => { const l = homeLayout([{ key: "sell", shown: false }, { key: "gone" as "sell", shown: true }, { key: "sell", shown: true }]); expect(l[0]).toEqual({ key: "sell", shown: false }); expect(l).toHaveLength(SECTION_KEYS.length); });
});
describe("pricing", () => {
  it("adds exclusive tax per line", () => expect(lineAmounts({ unitPaise: 10050, quantity: 3, taxBps: 1800 }, "exclusive")).toEqual({ subtotal: 30150, tax: 5427, total: 35577 }));
  it("extracts inclusive tax without changing the total", () => expect(lineAmounts({ unitPaise: 11800, quantity: 1, taxBps: 1800 }, "inclusive")).toEqual({ subtotal: 11800, tax: 1800, total: 11800 }));
  it("ignores rates while tax is off", () => expect(lineAmounts({ unitPaise: 500, quantity: 2, taxBps: 1800 }, "off").tax).toBe(0));
  it("applies free delivery at the threshold, not below it", () => {
    const line = [{ unitPaise: 50000, quantity: 1, taxBps: null }];
    expect(sellerTotals(line, "off", { feePaise: 6000, freeOverPaise: 50000 }).shipping).toBe(0);
    expect(sellerTotals(line, "off", { feePaise: 6000, freeOverPaise: 50001 }).total).toBe(56000);
  });
  it("records no commission when none is configured", () => { expect(commission(10000, null)).toBeNull(); expect(commission(10000, 550)).toBe(550); });
});
describe("order transitions", () => {
  it("lets a seller only move forward one step", () => { expect(canTransition("new", "accepted", "seller")).toBe(true); expect(canTransition("new", "shipped", "seller")).toBe(false); expect(canTransition("delivered", "new", "seller")).toBe(false); });
  it("stops customers cancelling once processing starts", () => { expect(canTransition("accepted", "cancelled", "customer")).toBe(true); expect(canTransition("processing", "cancelled", "customer")).toBe(false); expect(canTransition("new", "accepted", "customer")).toBe(false); });
  it("treats cancelled and returned as final", () => { for (const a of ["customer", "seller", "admin"] as const) { expect(allowedTransitions("cancelled", a)).toEqual([]); expect(allowedTransitions("returned", a)).toEqual([]); } });
});
describe("Indian formats", () => {
  it("normalises mobile numbers", () => { for (const v of ["98765 43210", "+91-98765-43210", "09876543210", "919876543210"]) expect(normalisePhone(v)).toBe("+919876543210"); expect(normalisePhone("12345 67890")).toBeNull(); });
  it("checks the GSTIN check character", () => { expect(isGstin("27AAPFU0939F1ZV")).toBe(true); expect(isGstin("27AAPFU0939F1ZW")).toBe(false); expect(isGstin("27aapfu0939f1zv")).toBe(false); });
  it("parses rupee amounts exactly", () => { expect(rupeesToPaise("1,249.5")).toBe(124950); expect(rupeesToPaise("₹0.07")).toBe(7); expect(rupeesToPaise("1e3")).toBeNull(); expect(rupeesToPaise("-5")).toBeNull(); });
});
it("defuses spreadsheet formulas in CSV", () => expect(toCsv([["=HYPERLINK(1)", 'a"b', -5]])).toBe('\uFEFF"\'=HYPERLINK(1)","a""b","-5"\r\n'));
it("treats unit spellings as equal in search", () => { expect(searchTerms("3.3 V regulator")).toEqual(searchTerms("3.3V regulator")); expect(searchTerms("16-bit ADC")).toEqual(["16bit", "adc"]); expect(searchTerms("%_")).toEqual([]); });

describe("compatibility", () => {
  const part = (slug: string): Part => {
    const p = products.find((x) => x.slug === slug)!;
    return { name: p.mpn, specs: (p.specs as [string, string, { options?: string[]; min?: number; max?: number }?][]).map(([key, text, o = {}]) => ({ key, text, options: o.options ?? [], min: o.min ?? null, max: o.max ?? null })) };
  };
  const verdict = (a: string, b: string) => checkCompatibility(part(a), part(b));
  it("accepts a 3.3 V sensor on a 3.3 V host", () => expect(verdict("raspberry-pi-4-model-b", "bosch-bme280").overall).not.toBe("incompatible"));
  it("rejects a 3.6 V sensor on 5 V logic and says why", () => { const r = verdict("arduino-uno-r3", "bosch-bme280"); expect(r.overall).toBe("incompatible"); expect(r.findings.find((f) => f.topic === "Logic level")!.explanation).toContain("level shifter"); });
  it("does not guess when the logic level is undocumented", () => expect(verdict("esp32-devkitc-v4", "bosch-bme280").overall).toBe("insufficient"));
  it("lets one regulator feed another in either order", () => { for (const r of [verdict("ti-lm2596s-5", "ti-tlv1117lv33"), verdict("ti-tlv1117lv33", "ti-lm2596s-5")]) { expect(r.overall).toBe("compatible"); expect(r.findings[0].explanation).toMatch(/^LM2596\S* provides 5 V/); } });
  it("lets a controller drive a PWM motor driver, but not a sensor", () => { expect(verdict("raspberry-pi-pico-2", "ti-drv8833").overall).toBe("verify"); expect(verdict("bosch-bme280", "ti-drv8833").overall).toBe("incompatible"); });
  it("reports parts with no common bus", () => expect(verdict("bosch-bme280", "ti-drv8825").findings.find((f) => f.topic === "Communication interface")!.verdict).toBe("incompatible"));
  it("notes that two peripherals need a controller", () => expect(verdict("bosch-bme280", "ti-ads1115").findings.find((f) => f.topic === "Communication interface")!.explanation).toContain("neither is a controller"));
  it("matches a regulator to its load", () => { expect(verdict("ti-tlv1117lv33", "stm32f103c8t6").findings[0].verdict).toBe("compatible"); expect(verdict("ti-tlv1117lv33", "ti-drv8825").overall).toBe("incompatible"); });
  it("gives the same result in either order", () => { for (const a of products) for (const b of products) if (a !== b) expect(verdict(a.slug, b.slug).overall).toBe(verdict(b.slug, a.slug).overall); });
});

describe("login pages", () => {
  it("sends each site to its own login", () => {
    expect(loginPath("/admin/orders?status=new")).toBe("/admin/login?next=%2Fadmin%2Forders%3Fstatus%3Dnew");
    expect(loginPath("/seller")).toBe("/seller/login?next=%2Fseller");
    expect(loginPath("/account/orders")).toBe("/login?next=%2Faccount%2Forders");
    expect(loginPath("/seller/register")).toBe("/login?next=%2Fseller%2Fregister");
    expect(loginPath("/sellers/x")).toBe("/login?next=%2Fsellers%2Fx");
  });
  it("leaves only the login pages themselves open", () => {
    expect(["/login", "/admin/login", "/seller/login"].every(isLoginPage)).toBe(true);
    expect(["/admin", "/admin/login/x", "/seller/logins"].some(isLoginPage)).toBe(false);
  });
});

describe("separate websites", () => {
  const on = (fn: () => void) => { process.env.ADMIN_URL = "http://admin.test"; process.env.SELLER_URL = "http://seller.test"; try { fn(); } finally { delete process.env.ADMIN_URL; delete process.env.SELLER_URL; } };
  const shop = () => (process.env.APP_URL ?? "http://localhost:3000");
  it("does nothing until both addresses are set", () => {
    expect(otherSite("/admin", "shop")).toBeNull(); expect(siteLink("/seller")).toBe("/seller"); expect(siteOfHost("admin.test")).toBe("shop");
  });
  it("recognises each site by its host", () => on(() => {
    expect(["admin.test", "seller.test", "evil.test", null].map(siteOfHost)).toEqual(["admin", "seller", "shop", "shop"]);
  }));
  it("serves each page on one site only", () => on(() => {
    expect(otherSite("/admin/orders?status=new", "shop")).toBe("http://admin.test/admin/orders?status=new");
    expect(otherSite("/seller", "admin")).toBe("http://seller.test/seller");
    expect(otherSite("/admin", "seller")).toBe("http://admin.test/admin");
    expect(otherSite("/", "admin")).toBe("http://admin.test/admin");
    expect(otherSite("/login", "seller")).toBe("http://seller.test/seller/login");
    expect(otherSite("/products/x", "seller")).toBe(shop() + "/products/x");
    expect(otherSite("/sellers/x", "shop")).toBeNull(); expect(otherSite("/admin/login", "admin")).toBeNull();
  }));
  it("keeps applications in the shop", () => on(() => {
    expect(otherSite("/seller/register", "shop")).toBeNull(); expect(otherSite("/seller/verification", "shop")).toBeNull(); expect(otherSite("/seller/verification", "seller")).toBeNull();
    expect(otherSite("/seller/register", "seller")).toBe(shop() + "/seller/register"); expect(loginPath("/seller/verification", "shop")).toBe("/login?next=%2Fseller%2Fverification");
  }));
});
describe("online payment methods", () => {
  it("offers all of them until the owner switches some off", () => { expect(offered([])).toEqual(ONLINE_METHODS); expect(offered(["emi", "paylater"])).toEqual(["upi", "card", "netbanking", "wallet"]); });
  it("shows the chosen one first and hides those that are off", () => {
    const { display } = windowConfig("card", offered(["emi"]));
    expect(display.blocks.chosen.instruments).toEqual([{ method: "card" }]); expect(display.sequence).toEqual(["block.chosen"]); expect(display.hide).toEqual([{ method: "emi" }]);
  });
});
