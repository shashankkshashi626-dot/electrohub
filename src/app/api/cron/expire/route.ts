import { asSystem, sql } from "@/server/db";
import { safeEqual } from "@/server/crypto";
import { expireUnpaidOrders } from "@/server/orders";

/** Call every few minutes with the header "Authorization: Bearer CRON_SECRET". */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || !safeEqual(req.headers.get("authorization") ?? "", `Bearer ${secret}`)) return new Response("Not found", { status: 404 });
  const released = await expireUnpaidOrders();
  await asSystem(async (db) => {
    await db.run(sql`DELETE FROM sessions WHERE expires_at < now()`);
    await db.run(sql`DELETE FROM auth_tokens WHERE expires_at < now()`);
    await db.run(sql`DELETE FROM rate_limits WHERE window_start < now() - interval '1 day'`);
    await db.run(sql`DELETE FROM carts WHERE guest_hash IS NOT NULL AND updated_at < now() - interval '60 days'`);
  });
  return Response.json({ released });
}
