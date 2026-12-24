import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import { asSystem } from "@/server/db";
import { env } from "@/server/env";
import { finishGoogle, GoogleError, googleUser } from "@/server/google";
import { limit } from "@/server/rate-limit";
import { cookieName, createSession, mergeGuestCart, safeNext } from "@/server/session";

/** Google returns the visitor here. */
export async function GET(req: NextRequest) {
  const go = (path: string) => new Response(null, { status: 302, headers: { Location: env.appUrl + path, "Cache-Control": "no-store" } });
  const jar = await cookies(), name = cookieName("eh_google"), attempt = jar.get(name)?.value, q = req.nextUrl.searchParams;
  jar.set(name, "", { httpOnly: true, sameSite: "lax", secure: env.secureCookies, path: "/", maxAge: 0 });
  try {
    await limit("google-callback", 50, 900);
    const { profile, next } = await finishGoogle(attempt, { state: q.get("state"), code: q.get("code"), error: q.get("error") });
    const userId = await googleUser(profile);
    await asSystem(async (db) => { await createSession(db, userId); await mergeGuestCart(db, userId); });
    return go(safeNext(next));
  } catch (e) {
    const code = e instanceof GoogleError ? e.code : "failed";
    if (code === "failed") console.error("Google login failed:", (e as Error).message);
    return go(`/login?google=${code}`);
  }
}
