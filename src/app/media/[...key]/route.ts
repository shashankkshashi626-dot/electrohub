import { getObject } from "@/server/storage";

/** Public product photos only. Business documents live under a different prefix and are never served here. */
export async function GET(_: Request, { params }: { params: Promise<{ key: string[] }> }) {
  const key = (await params).key.join("/"), body = key.startsWith("product/") ? await getObject(key) : null;
  if (!body) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(body), { headers: { "Content-Type": "image/webp", "Cache-Control": "public, max-age=31536000, immutable" } });
}
