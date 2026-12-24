import { z } from "zod";
import { isGstin, isIfsc, isPin, normalisePhone, STATES } from "./india";
import { rupeesToPaise } from "./format";

export const text = (label: string, max = 200, min = 1) =>
  z.string({ error: `Enter ${label}.` }).trim().min(min, min > 1 ? `Use at least ${min} characters for ${label}.` : `Enter ${label}.`).max(max, `Keep this under ${max} characters.`);
export const optional = (max = 200) => z.string().trim().max(max, `Keep this under ${max} characters.`).default("").transform((s) => s || null);
export const email = z.string().trim().toLowerCase().max(254).pipe(z.email("Enter a valid email address."));
export const password = z.string().min(10, "Use at least 10 characters.").max(200, "Keep this under 200 characters.");
export const phone = z.string().trim().transform((v, ctx) => {
  const p = normalisePhone(v);
  if (!p) { ctx.addIssue({ code: "custom", message: "Enter a 10-digit Indian mobile number." }); return z.NEVER; }
  return p;
});
export const optionalPhone = z.string().trim().default("").transform((v, ctx) => {
  if (!v) return null;
  const p = normalisePhone(v);
  if (!p) { ctx.addIssue({ code: "custom", message: "Enter a 10-digit Indian mobile number." }); return z.NEVER; }
  return p;
});
export const pin = z.string().trim().refine(isPin, "Enter a 6-digit PIN code.");
export const state = z.enum(STATES, { error: "Choose a state." });
export const gstin = z.string().trim().toUpperCase().default("").refine((s) => !s || isGstin(s), "This GSTIN is not valid. Check all 15 characters.").transform((s) => s || null);
export const ifsc = z.string().trim().toUpperCase().refine(isIfsc, "Enter an 11-character IFSC.");
export const httpsUrl = z.string().trim().max(600).refine((s) => { try { return new URL(s).protocol === "https:"; } catch { return false; } }, "Enter a full address that starts with https://");
export const optionalUrl = z.string().trim().default("").pipe(z.union([z.literal("").transform(() => null), httpsUrl]));
export const rupees = z.string().trim().transform((v, ctx) => {
  const p = rupeesToPaise(v);
  if (p === null) { ctx.addIssue({ code: "custom", message: "Enter an amount in rupees, such as 249.50." }); return z.NEVER; }
  return p;
});
export const optionalRupees = z.string().trim().default("").transform((v, ctx) => {
  if (!v) return null;
  const p = rupeesToPaise(v);
  if (!p) { ctx.addIssue({ code: "custom", message: "Enter an amount in rupees, or leave this empty." }); return z.NEVER; }
  return p;
});
export const rateBps = z.string().trim().regex(/^\d{1,3}(\.\d{1,2})?$/, "Enter a percentage, such as 5 or 12.5.").transform((s) => Math.round(Number(s) * 100)).refine((n) => n <= 10000, "Enter 100 or less.");
export const whole = (min: number, max: number) => z.coerce.number({ error: "Enter a whole number." }).int("Enter a whole number.").min(min, `Enter ${min} or more.`).max(max, `Enter ${max} or less.`);
export const id = z.uuid("Something is missing. Reload the page and try again.");
export const checked = z.preprocess((v) => v === "on" || v === "true", z.boolean());
export const many = z.preprocess((v) => (v === undefined ? [] : Array.isArray(v) ? v : [v]), z.array(z.string()));

export const addressSchema = z.object({
  label: text("a label", 40).default("Address"),
  fullName: text("the recipient's name", 120),
  phone, line1: text("the address", 200), line2: optional(200), city: text("the city", 100), state, pin,
});
export type AddressInput = z.infer<typeof addressSchema>;
