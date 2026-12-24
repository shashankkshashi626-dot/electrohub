import { type NextRequest, NextResponse } from "next/server";
import { isLoginPage, loginPath } from "@/lib/login-path";
import { otherSite, separateSites, siteOfHost, siteUrl } from "@/lib/sites";

/** Keeps each site to its own pages, adds a per-request Content-Security-Policy and sends visitors without a session to the login page.
 *  This is a convenience only. Every page and action checks the session and role on the server. */
export function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  const site = siteOfHost(req.headers.get("host")), internal = pathname.startsWith("/_next") || pathname.startsWith("/__next");
  const elsewhere = internal ? null : otherSite(pathname + search, site);
  if (elsewhere?.startsWith(`${siteUrl("shop")}/`)) {
    const headers = new Headers(req.headers);
    headers.set("x-shop-path", pathname + search);
    return NextResponse.rewrite(new URL("/to-shop", req.nextUrl), { request: { headers } });
  }
  if (elsewhere) return NextResponse.redirect(elsewhere);
  const secure = (process.env.APP_URL ?? "").startsWith("https://");
  if (/^\/(account|admin|seller|checkout)(\/|$)/.test(pathname) && !isLoginPage(pathname) && !req.cookies.has(secure ? "__Host-eh_session" : "eh_session")) {
    return NextResponse.redirect(new URL(loginPath(pathname + search, site), separateSites() ? siteUrl(site) : req.nextUrl));
  }
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64"), dev = process.env.NODE_ENV === "development";
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    `connect-src 'self' https://*.razorpay.com${dev ? " ws: wss:" : ""}`,
    "frame-src https://*.razorpay.com",
    "object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'none'",
    ...(secure ? ["upgrade-insecure-requests"] : []),
  ].join("; ");
  const headers = new Headers(req.headers);
  headers.set("x-nonce", nonce);
  headers.set("x-site", site);
  headers.set("x-pathname", pathname + search);
  headers.set("Content-Security-Policy", csp);
  const res = NextResponse.next({ request: { headers } });
  res.headers.set("Content-Security-Policy", csp);
  if (site !== "shop") res.headers.set("X-Robots-Tag", "noindex");
  return res;
}
export const config = { matcher: [{ source: "/((?!_next/static|_next/image|parts/|media/|icon.svg|api/).*)" }] };
