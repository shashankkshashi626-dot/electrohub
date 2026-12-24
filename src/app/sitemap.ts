import type { MetadataRoute } from "next";
import { asPublic, sql } from "@/server/db";
import { env } from "@/server/env";

export const dynamic = "force-dynamic";
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const rows = await asPublic((db) => db.many<{ path: string; at: Date | null }>(sql`
    SELECT '/products/' || slug AS path, approved_at AS at FROM products WHERE status = 'approved' AND kind = 'part' UNION ALL SELECT '/categories/' || slug, NULL FROM categories WHERE active
    UNION ALL SELECT '/' || slug, updated_at FROM content_pages WHERE NOT is_draft UNION ALL SELECT '/sellers/' || slug, reviewed_at FROM sellers WHERE status = 'approved' UNION ALL SELECT '/projects/shared/' || slug, reviewed_at FROM shared_projects WHERE status = 'approved' LIMIT 49000`));
  const fixed = ["", "/products", "/categories", "/new-arrivals", "/best-sellers", "/projects", "/resources", "/tools", "/tools/compatibility", "/tools/pc-builder", "/compare", "/contact", "/become-a-supplier"];
  return [...fixed.map((p) => ({ url: env.appUrl + p })), ...rows.map((r) => ({ url: env.appUrl + r.path, lastModified: r.at ?? undefined }))];
}
