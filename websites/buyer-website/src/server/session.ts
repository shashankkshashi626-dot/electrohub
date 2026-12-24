import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { type Actor, asSystem, type Db, sql } from "./db";
import { loginPath } from "@/lib/login-path";
import { siteLink, type SiteName } from "@/lib/sites";
import { env } from "./env";
import { randomToken, sha256 } from "./crypto";

const SESSION_DAYS = 14, CART_DAYS = 60;
export const cookieName = (base: string) => (env.secureCookies ? `__Host-${base}` : base);
const options = (days: number) => ({ httpOnly: true, sameSite: "lax" as const, secure: env.secureCookies, path: "/", maxAge: days * 86400 });

export type Session = {
  user: { id: string; email: string; role: "customer" | "seller" | "admin"; name: string; verified: boolean };
  seller: { id: string; slug: string; name: string; status: "pending" | "approved" | "rejected" | "suspended" } | null;
};

export async function createSession(db: Db, userId: string) {
  const token = randomToken();
  const ua = (await headers()).get("user-agent")?.slice(0, 200) ?? null;
  await db.run(sql`DELETE FROM sessions WHERE user_id = ${userId} AND expires_at < now()`);
  await db.run(sql`INSERT INTO sessions (token_hash, user_id, expires_at, user_agent) VALUES (${sha256(token)}, ${userId}, now() + make_interval(days => ${SESSION_DAYS}), ${ua})`);
  (await cookies()).set(cookieName("eh_session"), token, options(SESSION_DAYS));
}
export async function destroySession() {
  const jar = await cookies(), token = jar.get(cookieName("eh_session"))?.value;
  if (token) await asSystem((db) => db.run(sql`DELETE FROM sessions WHERE token_hash = ${sha256(token)}`));
  jar.set(cookieName("eh_session"), "", { ...options(0), maxAge: 0 });
}

export async function findSession(token: string): Promise<Session | null> {
  const r = await asSystem((db) => db.maybe<{ id: string; email: string; role: Session["user"]["role"]; name: string | null; verified: boolean; sid: string | null; sslug: string; sname: string; sstatus: NonNullable<Session["seller"]>["status"] }>(sql`
    SELECT u.id, u.email, u.role, p.full_name AS name, u.email_verified_at IS NOT NULL AS verified,
           s.id AS sid, s.slug AS sslug, s.business_name AS sname, s.status AS sstatus
    FROM sessions x JOIN users u ON u.id = x.user_id
    LEFT JOIN user_profiles p ON p.user_id = u.id LEFT JOIN sellers s ON s.user_id = u.id
    WHERE x.token_hash = ${sha256(token)} AND x.expires_at > now() AND u.status = 'active'`));
  return r && {
    user: { id: r.id, email: r.email, role: r.role, name: r.name ?? r.email, verified: r.verified },
    seller: r.sid ? { id: r.sid, slug: r.sslug, name: r.sname, status: r.sstatus } : null,
  };
}
export const getSession = cache(async (): Promise<Session | null> => {
  const token = (await cookies()).get(cookieName("eh_session"))?.value;
  return token ? findSession(token) : null;
});

/** Database identity for this visitor. A suspended seller loses the seller identity at once. */
export const actorFor = (s: Session | null, guest: string | null = null): Actor =>
  s ? { role: s.user.role, userId: s.user.id, sellerId: s.seller?.status === "suspended" ? null : (s.seller?.id ?? null) } : { role: "public", guest };

export async function currentActor(): Promise<Actor> {
  const token = (await cookies()).get(cookieName("eh_cart"))?.value;
  return actorFor(await getSession(), token ? sha256(token) : null);
}
/** For server actions that write to a cart: makes sure a guest has a cart cookie. */
export async function cartActor(): Promise<Actor> {
  const session = await getSession();
  if (session) return actorFor(session);
  const jar = await cookies();
  let token = jar.get(cookieName("eh_cart"))?.value;
  if (!token) { token = randomToken(); jar.set(cookieName("eh_cart"), token, options(CART_DAYS)); }
  return actorFor(null, sha256(token));
}
/** Moves a guest's cart into their account after login. */
export async function mergeGuestCart(db: Db, userId: string) {
  const jar = await cookies(), token = jar.get(cookieName("eh_cart"))?.value;
  if (!token) return;
  const guest = await db.maybe<{ id: string }>(sql`SELECT id FROM carts WHERE guest_hash = ${sha256(token)}`);
  if (guest) {
    const mine = await db.one<{ id: string }>(sql`INSERT INTO carts (user_id) VALUES (${userId}) ON CONFLICT (user_id) DO UPDATE SET updated_at = now() RETURNING id`);
    await db.run(sql`INSERT INTO cart_items (cart_id, seller_product_id, quantity) SELECT ${mine.id}, seller_product_id, quantity FROM cart_items WHERE cart_id = ${guest.id}
      ON CONFLICT (cart_id, seller_product_id) DO UPDATE SET quantity = LEAST(9999, GREATEST(cart_items.quantity, EXCLUDED.quantity))`);
    await db.run(sql`DELETE FROM carts WHERE id = ${guest.id}`);
  }
  jar.set(cookieName("eh_cart"), "", { ...options(0), maxAge: 0 });
}

export async function requireUser(): Promise<Session> {
  const s = await getSession();
  if (s) return s;
  const h = await headers();
  redirect(loginPath(h.get("x-pathname") ?? "/account", (h.get("x-site") ?? undefined) as SiteName | undefined));
}
export async function requireSeller(): Promise<Session & { seller: NonNullable<Session["seller"]> }> {
  const s = await requireUser();
  if (!s.seller) redirect(siteLink("/become-a-supplier"));
  if (s.seller.status !== "approved") redirect("/seller/verification");
  return s as Session & { seller: NonNullable<Session["seller"]> };
}
/** Non-admins get a 404, so the portal does not announce itself. */
export async function requireAdmin(): Promise<Session> {
  const s = await requireUser();
  if (s.user.role !== "admin") notFound();
  return s;
}
/** Only same-site paths are accepted as a return address. */
export const safeNext = (v: unknown, fallback = "/account") =>
  typeof v === "string" && /^\/(?![/\\])[^\s\\]*$/.test(v) ? v : fallback;
