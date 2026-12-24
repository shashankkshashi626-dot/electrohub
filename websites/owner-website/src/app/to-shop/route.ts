import type { NextRequest } from "next/server";
import { siteUrl } from "@/lib/sites";
import { safeNext } from "@/server/session";

/** The proxy sends shop pages here when they are opened on the administrator or seller site. A redirect made in the
 *  proxy itself would lose its host, because Next.js shortens addresses that match its own. Only leads to the shop. */
export function GET(req: NextRequest) {
  return new Response(null, { status: 307, headers: { Location: siteUrl("shop") + safeNext(req.headers.get("x-shop-path"), "/") } });
}
