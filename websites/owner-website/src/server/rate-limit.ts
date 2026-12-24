import "server-only";
import { headers } from "next/headers";
import { asSystem, sql } from "./db";
import { sha256 } from "./crypto";
import { UserError } from "./errors";

/** Fixed window counter in PostgreSQL, so limits hold across server instances. */
export async function hit(key: string, limit: number, windowSeconds: number): Promise<boolean> {
  const row = await asSystem((db) => db.one<{ hits: number }>(sql`
    INSERT INTO rate_limits (key, window_start, hits) VALUES (${key}, now(), 1)
    ON CONFLICT (key) DO UPDATE SET
      hits = CASE WHEN rate_limits.window_start < now() - make_interval(secs => ${windowSeconds}) THEN 1 ELSE rate_limits.hits + 1 END,
      window_start = CASE WHEN rate_limits.window_start < now() - make_interval(secs => ${windowSeconds}) THEN now() ELSE rate_limits.window_start END
    RETURNING hits`));
  return row.hits <= limit;
}
/** Address as reported by the trusted proxy. TRUST_PROXY=false when the app faces the internet directly. */
export async function clientIp() {
  if (process.env.TRUST_PROXY === "false") return "direct";
  const h = await headers();
  return h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",").at(-1)?.trim() ?? "unknown";
}
export async function limit(action: string, max: number, windowSeconds: number, subject?: string) {
  const who = subject ?? (await clientIp());
  if (!(await hit(`${action}:${sha256(who).slice(0, 32)}`, max, windowSeconds)))
    throw new UserError("Too many attempts. Wait a few minutes and try again.");
}
