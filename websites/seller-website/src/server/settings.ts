import "server-only";
import { cache } from "react";
import { asPublic, type Db, sql } from "./db";
import type { TaxMode } from "@/lib/pricing";
import type { Section } from "@/lib/storefront";

export type Settings = {
  taxMode: TaxMode; codEnabled: boolean; returnWindowDays: number | null;
  supportEmail: string; supportPhone: string; businessAddress: string; announcement: string;
  ordersOpen: boolean; closedMessage: string; heroTitle: string; heroText: string; heroImage: string;
  homeSections: Section[]; hiddenOffers: string[]; hiddenLinks: string[]; featuredCount: number;
  /** Online payment methods the owner has switched off. */
  hiddenPay: string[];
};
const DEFAULTS: Settings = {
  taxMode: "off", codEnabled: false, returnWindowDays: null,
  supportEmail: "", supportPhone: "", businessAddress: "",
  announcement: "Engineering components for students, makers and professionals",
  ordersOpen: true, closedMessage: "We are not taking new orders right now. Please come back soon.",
  heroTitle: "Build the future, component by component.", heroText: "Discover development boards, sensors, processors and electronic components with manufacturer-documented specifications.", heroImage: "",
  homeSections: [], hiddenOffers: [], hiddenLinks: [], featuredCount: 4, hiddenPay: [],
};
export async function readSettings(db: Db): Promise<Settings> {
  const rows = await db.many<{ key: string; value: unknown }>(sql`SELECT key, value FROM settings`);
  return { ...DEFAULTS, ...Object.fromEntries(rows.map((r) => [r.key, r.value])) };
}
export const getSettings = cache(() => asPublic(readSettings));
export async function writeSettings(db: Db, patch: Partial<Settings>) {
  for (const [key, value] of Object.entries(patch))
    await db.run(sql`INSERT INTO settings (key, value) VALUES (${key}, ${JSON.stringify(value)}::jsonb) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`);
}
/** Category rule first, then the default rule, otherwise null. */
export async function rateFor(db: Db, table: "tax_rules" | "commission_rules", categoryId: string): Promise<number | null> {
  const q = table === "tax_rules"
    ? sql`SELECT rate_bps FROM tax_rules WHERE category_id = ${categoryId} OR category_id IS NULL ORDER BY category_id NULLS LAST LIMIT 1`
    : sql`SELECT rate_bps FROM commission_rules WHERE category_id = ${categoryId} OR category_id IS NULL ORDER BY category_id NULLS LAST LIMIT 1`;
  return (await db.maybe<{ rate_bps: number }>(q))?.rate_bps ?? null;
}
