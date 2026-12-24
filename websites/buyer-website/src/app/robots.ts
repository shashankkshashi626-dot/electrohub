import type { MetadataRoute } from "next";
import { env } from "@/server/env";
export const dynamic = "force-dynamic";
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/", disallow: ["/account", "/admin", "/seller/", "/cart", "/checkout", "/api/", "/search", "/login", "/register"] }, sitemap: `${env.appUrl}/sitemap.xml` };
}
