import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import { env } from "@/server/env";
import { startGoogle } from "@/server/google";
import { limit } from "@/server/rate-limit";
import { cookieName, safeNext } from "@/server/session";

/** Sends the visitor to Google. */
export async function GET(req: NextRequest) {
  const go = (to: string) => new Response(null, { status: 302, headers: { Location: to, "Cache-Control": "no-store" } });
  try {
    await limit("google", 50, 900);
    const { url, attempt } = startGoogle(safeNext(req.nextUrl.searchParams.get("next")));
    (await cookies()).set(cookieName("eh_google"), attempt, { httpOnly: true, sameSite: "lax", secure: env.secureCookies, path: "/", maxAge: 600 });
    return go(url);
  } catch (e) {
    console.error("Google login could not start:", (e as Error).message);
    return go(`${env.appUrl}/login?google=failed`);
  }
}
