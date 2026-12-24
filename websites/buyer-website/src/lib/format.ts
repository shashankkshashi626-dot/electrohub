const rupee = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });
const day = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" });
const moment = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });

export const inr = (paise: number) => rupee.format(paise / 100);
export const date = (d: Date | string) => day.format(new Date(d));
export const dateTime = (d: Date | string) => moment.format(new Date(d));
export const percent = (bps: number) => `${(bps / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}%`;
export const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-IN")} ${n === 1 ? one : many}`;
export const slugify = (s: string) =>
  s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80) || "item";

/** "1,249.50" -> 124950. Returns null when the text is not a rupee amount. */
export function rupeesToPaise(text: string): number | null {
  const t = text.replace(/[₹,\s]/g, "");
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(t)) return null;
  const [r, p = ""] = t.split(".");
  return Number(r) * 100 + Number(p.padEnd(2, "0"));
}
export const paiseToRupees = (p: number) => (p / 100).toFixed(2);
