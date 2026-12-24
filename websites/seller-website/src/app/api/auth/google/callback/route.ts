import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import { asSystem } from "@/server/db";
import { separateSites, siteOfHost, siteUrl } from "@/lib/sites";
import { env } from "@/server/env";
import { finishGoogle, GoogleError, googleUser, portalOf } from "@/server/google";
import { limit } from "@/server/rate-limit";
import { cookieName, createSession, destroySession, mergeGuestCart, safeNext } from "@/server/session";

/** Google returns the visitor here. */
export async function GET(req: NextRequest) {
  const jar = await cookies(), name = cookieName("eh_google"), attempt = jar.get(name)?.value, q = req.nextUrl.searchParams;
  const portal = separateSites() ? (siteOfHost(req.headers.get("host")) === "seller" ? "seller" : "shop") : portalOf(attempt);
  const go = (path: string) => new Response(null, { status: 302, headers: { Location: siteUrl(portal) + path, "Cache-Control": "no-store" } });
  jar.set(name, "", { httpOnly: true, sameSite: "lax", secure: env.secureCookies, path: "/", maxAge: 0 });
  try {
    await limit("google-callback", 50, 900);
    const { profile, next } = await finishGoogle(attempt, { state: q.get("state"), code: q.get("code"), error: q.get("error") });
    const userId = await googleUser(profile, portal);
    if (portal === "seller") await destroySession();
    await asSystem(async (db) => { await createSession(db, userId); await mergeGuestCart(db, userId); });
    return go(safeNext(next, portal === "seller" ? "/seller" : undefined));
  } catch (e) {
    const code = e instanceof GoogleError ? e.code : "failed";
    if (code === "failed") console.error("Google login failed:", (e as Error).message);
    return go(`${portal === "seller" ? "/seller" : ""}/login?google=${code}`);
  }
}
