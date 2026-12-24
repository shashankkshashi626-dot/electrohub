import { readFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

export const root = join(dirname(fileURLToPath(import.meta.url)), "..");

/** Loads .env without overriding variables that are already set. */
export function loadEnv(file = ".env") {
  const path = join(root, file);
  if (!existsSync(path)) return;
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^(["'])(.*)\1$/, "$2");
  }
}

export function sslFor(url) {
  return /[?&]sslmode=(require|verify)/.test(url) ? { rejectUnauthorized: process.env.DATABASE_SSL_NO_VERIFY !== "true" } : undefined;
}

/** The address without sslmode, which sslFor handles. Other settings, such as Neon's channel_binding, stay valid. */
export function withoutSslMode(url) {
  const u = new URL(url);
  u.searchParams.delete("sslmode");
  return u.toString();
}

/** Owner connection used by migrations and seeding. Row-level security sees it as the system. */
export async function ownerClient() {
  const url = process.env.DATABASE_ADMIN_URL || process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set. Copy .env.example to .env, or run: npm run local");
  const client = new pg.Client({ connectionString: withoutSslMode(url), ssl: sslFor(url) });
  await client.connect();
  await client.query("SELECT set_config('app.role', 'system', false)");
  return client;
}
