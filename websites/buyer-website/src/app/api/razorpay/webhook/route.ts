import { handleWebhook } from "@/server/payments";

export async function POST(req: Request) {
  const raw = await req.text();
  if (raw.length > 200_000) return new Response(null, { status: 413 });
  try { return new Response(null, { status: await handleWebhook(raw, req.headers.get("x-razorpay-signature")) }); }
  catch (e) { console.error("Razorpay webhook failed:", (e as Error).message); return new Response(null, { status: 500 }); }
}
