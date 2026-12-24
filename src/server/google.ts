import "server-only";
import { createHash } from "node:crypto";
import { hash } from "@node-rs/argon2";
import { z } from "zod";
import { audit } from "./audit";
import { randomToken, safeEqual } from "./crypto";
import { asSystem, sql } from "./db";
import { env } from "./env";
import { siteUrl } from "@/lib/sites";

/** Reasons shown on the login page. */
export const GOOGLE_ERRORS = {
  cancelled: "Google login was cancelled.",
  failed: "Google login did not work. Try again, or log in with your password.",
  unverified: "Google has not confirmed this email address, so it cannot be used to log in.",
  password: "An account with this email already exists. Log in with your password.",
  disabled: "This account is disabled. Contact support.",
  admin: "Administrators log in with a password on the administrator site.",
  seller: "This Google account has no seller profile. Apply to sell on Ohmnest first.",
} as const;
export type GoogleErrorCode = keyof typeof GOOGLE_ERRORS;
export class GoogleError extends Error { constructor(readonly code: GoogleErrorCode, detail?: string) { super(detail ?? code); } }

/** Customers log in on the shop and sellers on the seller site. Each has its own callback, because cookies belong to one address. */
export type GooglePortal = "shop" | "seller";
export const googleCallback = (portal: GooglePortal) => `${siteUrl(portal)}/api/auth/google/callback`;
export const portalOf = (attempt: string | undefined): GooglePortal => (attempt?.split(".")[3] === "seller" ? "seller" : "shop");

/** The attempt is kept in a short-lived cookie, so a reply is only accepted in the browser that asked for it. */
export function startGoogle(next: string, portal: GooglePortal = "shop") {
  const g = env.google;
  if (!g) throw new GoogleError("failed", "Google login is not configured");
  const state = randomToken(), verifier = randomToken(), nonce = randomToken(), url = new URL(g.authUrl);
  url.search = new URLSearchParams({
    client_id: g.id, redirect_uri: googleCallback(portal), response_type: "code", scope: "openid email profile", state, nonce,
    code_challenge: createHash("sha256").update(verifier).digest("base64url"), code_challenge_method: "S256", prompt: "select_account",
  }).toString();
  return { url: url.toString(), attempt: [state, verifier, nonce, portal, encodeURIComponent(next)].join(".") };
}

const claims = z.object({ iss: z.enum(["https://accounts.google.com", "accounts.google.com"]), aud: z.string(), exp: z.number(), nonce: z.string(), sub: z.string().min(1).max(255), email: z.email().max(254), email_verified: z.boolean(), name: z.string().optional(), hd: z.string().optional() });
export type GoogleProfile = Pick<z.output<typeof claims>, "sub" | "email" | "email_verified" | "name" | "hd">;

/** Checks the reply and swaps the code for a profile. The ID token comes straight from Google over HTTPS, so its claims are checked but not its signature. */
export async function finishGoogle(attempt: string | undefined, reply: { state: string | null; code: string | null; error: string | null }) {
  const g = env.google, [state, verifier, nonce, , ...next] = (attempt ?? "").split(".");
  if (!g || !state || !nonce || !reply.state || !safeEqual(state, reply.state)) throw new GoogleError("failed", "state does not match");
  if (reply.error) throw new GoogleError(reply.error === "access_denied" ? "cancelled" : "failed", reply.error);
  if (!reply.code) throw new GoogleError("failed", "no code");
  const res = await fetch(g.tokenUrl, { method: "POST", signal: AbortSignal.timeout(10_000), body: new URLSearchParams({ grant_type: "authorization_code", code: reply.code, client_id: g.id, client_secret: g.secret, redirect_uri: googleCallback(portalOf(attempt)), code_verifier: verifier }) });
  const body = (await res.json().catch(() => ({}))) as { id_token?: string; error?: string };
  if (!res.ok || !body.id_token) throw new GoogleError("failed", `token request: ${res.status} ${body.error ?? ""}`);
  let raw: unknown;
  try { raw = JSON.parse(Buffer.from(body.id_token.split(".")[1] ?? "", "base64url").toString("utf8")); } catch { throw new GoogleError("failed", "unreadable ID token"); }
  const c = claims.safeParse(raw);
  if (!c.success || c.data.aud !== g.id || c.data.exp * 1000 < Date.now() || !safeEqual(c.data.nonce, nonce)) throw new GoogleError("failed", "ID token was not accepted");
  return { profile: c.data as GoogleProfile, next: decodeURIComponent(next.join(".")) };
}

/** Finds, links or creates the account for a Google profile and returns its ID. The seller site only accepts accounts that already applied to sell, and changes nothing for others. */
export async function googleUser(p: GoogleProfile, portal: GooglePortal = "shop"): Promise<string> {
  if (!p.email_verified) throw new GoogleError("unverified");
  const email = p.email.toLowerCase(), unusable = await hash(randomToken());
  type Row = { id: string; role: string; status: string; verified: boolean };
  const allow = (u: Row) => { if (u.status !== "active") throw new GoogleError("disabled"); if (u.role === "admin") throw new GoogleError("admin"); };
  return asSystem(async (db) => {
    const sells = async (id: string) => { if (portal === "seller" && !(await db.maybe(sql`SELECT 1 FROM sellers WHERE user_id = ${id}`))) throw new GoogleError("seller"); };
    const known = await db.maybe<Row>(sql`SELECT u.id, u.role, u.status, true AS verified FROM user_identities i JOIN users u ON u.id = i.user_id WHERE i.provider = 'google' AND i.subject = ${p.sub}`);
    if (known) { allow(known); await sells(known.id); return known.id; }
    const link = (id: string) => db.run(sql`INSERT INTO user_identities (provider, subject, user_id) VALUES ('google', ${p.sub}, ${id})`);
    const old = await db.maybe<Row>(sql`SELECT id, role, status, email_verified_at IS NOT NULL AS verified FROM users WHERE email = ${email} FOR UPDATE`);
    if (!old) {
      if (portal === "seller") throw new GoogleError("seller");
      const { id } = await db.one<{ id: string }>(sql`INSERT INTO users (email, password_hash, email_verified_at) VALUES (${email}, ${unusable}, now()) RETURNING id`);
      await db.run(sql`INSERT INTO user_profiles (user_id, full_name) VALUES (${id}, ${(p.name?.trim() || email.split("@")[0]).slice(0, 120)})`);
      await link(id);
      return id;
    }
    allow(old);
    await sells(old.id);
    // Google only vouches for who owns an address today when it runs that mailbox.
    if (!email.endsWith("@gmail.com") && !p.hd) throw new GoogleError("password");
    if (await db.maybe(sql`SELECT 1 FROM user_identities WHERE provider = 'google' AND user_id = ${old.id}`)) throw new GoogleError("password");
    if (!old.verified) {
      // Whoever registered this address never proved they own it, so their password and logins stop working.
      await db.run(sql`UPDATE users SET password_hash = ${unusable}, email_verified_at = now() WHERE id = ${old.id}`);
      await db.run(sql`DELETE FROM sessions WHERE user_id = ${old.id}`);
      await db.run(sql`DELETE FROM auth_tokens WHERE user_id = ${old.id}`);
    }
    await link(old.id);
    await audit(db, { id: old.id, email }, "account.google_linked", "user", old.id);
    return old.id;
  });
}
