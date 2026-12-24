import "server-only";
import { asSystem, type Db, sql } from "./db";
import { hmacHex, safeEqual } from "./crypto";
import { env } from "./env";
import { UserError } from "./errors";
import { audit, type AuditActor } from "./audit";
import { confirmPaid, openRefund } from "./orders";

type Provider = NonNullable<typeof env.razorpay>;
const gateway = () => { const r = env.razorpay; if (!r) throw new UserError("Online payment is not set up yet."); return r; };

async function call<T>(r: Provider, path: string, body?: object): Promise<T> {
  const res = await fetch(`${r.api}/v1${path}`, {
    method: body ? "POST" : "GET", body: body && JSON.stringify(body), cache: "no-store", signal: AbortSignal.timeout(15000),
    headers: { Authorization: `Basic ${Buffer.from(`${r.id}:${r.secret}`).toString("base64")}`, "Content-Type": "application/json" },
  }).catch(() => null);
  if (!res?.ok) { console.error(`Razorpay ${path} failed with status ${res?.status ?? "no response"}`); throw new UserError("The payment service did not respond. Try again in a minute."); }
  return res.json() as Promise<T>;
}

/** Creates the gateway order once, using the total stored on the server. */
export async function startPayment(orderId: string, userId: string) {
  const r = gateway();
  const order = await asSystem((db) => db.maybe<{ number: string; total_paise: number; contact_name: string; contact_email: string; contact_phone: string; provider_order_id: string | null }>(sql`
    SELECT o.*, p.provider_order_id FROM orders o LEFT JOIN payments p ON p.order_id = o.id AND p.provider = 'razorpay' AND p.status = 'created'
    WHERE o.id = ${orderId} AND o.customer_id = ${userId} AND o.status = 'pending_payment' AND o.payment_due_at > now()`));
  if (!order) throw new UserError("This order can no longer be paid. Your items are back in stock, so you can order again.");
  let ref = order.provider_order_id;
  if (!ref) {
    ref = (await call<{ id: string }>(r, "/orders", { amount: order.total_paise, currency: "INR", receipt: order.number })).id;
    await asSystem((db) => db.run(sql`INSERT INTO payments (order_id, customer_id, provider, provider_order_id, amount_paise, status, test_mode) VALUES (${orderId}, ${userId}, 'razorpay', ${ref}, ${order.total_paise}, 'created', ${r.test})`));
  }
  return { key: r.id, providerOrderId: ref, amount: order.total_paise, number: order.number, name: order.contact_name, email: order.contact_email, phone: order.contact_phone, test: r.test };
}

/** The signature proves the callback came from the gateway; the lookup proves amount and status. */
export async function verifyPayment(input: { providerOrderId: string; paymentId: string; signature: string }, userId: string) {
  const r = gateway();
  if (!safeEqual(hmacHex(r.secret, `${input.providerOrderId}|${input.paymentId}`), input.signature)) throw new UserError("This payment could not be verified. If money left your account, contact support with your order number.");
  type Payment = { order_id: string; amount: number; currency: string; status: string };
  let p = await call<Payment>(r, `/payments/${encodeURIComponent(input.paymentId)}`);
  // Accounts without automatic capture leave the payment authorised until the server captures it.
  if (p.order_id === input.providerOrderId && p.status === "authorized")
    p = await call<Payment>(r, `/payments/${encodeURIComponent(input.paymentId)}/capture`, { amount: p.amount, currency: p.currency });
  if (p.order_id !== input.providerOrderId || p.status !== "captured") throw new UserError("The bank has not confirmed this payment yet. Your order page will update when it does.");
  return asSystem((db) => capture(db, input.providerOrderId, input.paymentId, p.amount, p.currency, userId));
}

/** Safe to call twice for one payment: the browser callback and the webhook both arrive here. */
export async function capture(db: Db, providerOrderId: string, paymentId: string, amount: number, currency: string, userId?: string): Promise<string> {
  const pay = await db.maybe<{ id: string; order_id: string; customer_id: string; amount_paise: number; status: string }>(sql`SELECT * FROM payments WHERE provider_order_id = ${providerOrderId} FOR UPDATE`);
  if (!pay || (userId && pay.customer_id !== userId)) throw new UserError("This payment does not match an order.");
  if (pay.status === "captured") return pay.order_id;
  if (amount !== pay.amount_paise || currency !== "INR") { await audit(db, null, "payment.mismatch", "payment", pay.id, { amount, expected: pay.amount_paise, currency }); throw new UserError("The amount paid does not match this order. Contact support."); }
  await db.run(sql`UPDATE payments SET status = 'captured', provider_payment_id = ${paymentId}, captured_at = now() WHERE id = ${pay.id}`);
  await audit(db, null, "payment.captured", "payment", pay.id, { amount });
  // Paid after the hold expired and the order was cancelled: keep the record and return the money.
  if (!(await confirmPaid(db, pay.order_id))) await openRefund(db, pay.order_id, null, pay.customer_id, pay.amount_paise, "Payment arrived after the order was cancelled");
  return pay.order_id;
}

type Webhook = { event: string; payload: { payment?: { entity: { id: string; order_id: string; amount: number; currency: string } }; refund?: { entity: { id: string; status: string } } } };
export async function handleWebhook(raw: string, signature: string | null): Promise<number> {
  const r = env.razorpay;
  if (!r?.webhook) return 503;
  if (!signature || !safeEqual(hmacHex(r.webhook, raw), signature)) return 401;
  const w = JSON.parse(raw) as Webhook, p = w.payload.payment?.entity, f = w.payload.refund?.entity;
  await asSystem(async (db) => {
    if (w.event === "payment.captured" && p) { if (await db.maybe(sql`SELECT 1 FROM payments WHERE provider_order_id = ${p.order_id}`)) await capture(db, p.order_id, p.id, p.amount, p.currency); }
    else if (w.event === "refund.processed" && f) await db.run(sql`UPDATE refunds SET status = 'processed', resolved_at = now() WHERE reference = ${f.id} AND status = 'processing'`);
    else if (w.event === "refund.failed" && f) await db.run(sql`UPDATE refunds SET status = 'failed', resolved_at = now() WHERE reference = ${f.id} AND status = 'processing'`);
  });
  return 200;
}

/** Sends an online refund to the gateway, or records one that was paid by hand for cash orders. */
export async function processRefund(refundId: string, by: NonNullable<AuditActor>, reference: string | null) {
  const f = await asSystem(async (db) => {
    const row = await db.maybe<{ id: string; amount_paise: number; provider: string; provider_payment_id: string | null }>(sql`
      SELECT f.id, f.amount_paise, p.provider, p.provider_payment_id FROM refunds f JOIN payments p ON p.id = f.payment_id WHERE f.id = ${refundId} AND f.status IN ('requested','failed') FOR UPDATE OF f`);
    if (!row) throw new UserError("This refund has already been handled.");
    if (row.provider === "cod" && !reference) throw new UserError("Enter the bank transfer reference.", { reference: "Enter the bank transfer reference." });
    await db.run(sql`UPDATE refunds SET status = 'processing' WHERE id = ${row.id}`);
    return row;
  });
  if (f.provider === "cod") {
    await asSystem(async (db) => {
      await db.run(sql`UPDATE refunds SET status = 'processed', reference = ${reference}, resolved_at = now() WHERE id = ${f.id}`);
      await audit(db, by, "refund.recorded", "refund", f.id, { amount: f.amount_paise, reference });
    });
    return;
  }
  try {
    type Refund = { id: string; status: string; notes?: { refund_id?: string } };
    // An earlier attempt may have reached the gateway before timing out. Reuse it instead of paying twice.
    const sent = (await call<{ items: Refund[] }>(gateway(), `/payments/${f.provider_payment_id}/refunds`)).items.find((x) => x.notes?.refund_id === f.id && x.status !== "failed");
    const out = sent ?? (await call<Refund>(gateway(), `/payments/${f.provider_payment_id}/refund`, { amount: f.amount_paise, notes: { refund_id: f.id } }));
    await asSystem(async (db) => {
      await db.run(sql`UPDATE refunds SET reference = ${out.id}, status = ${out.status === "processed" ? "processed" : "processing"}, resolved_at = CASE WHEN ${out.status === "processed"} THEN now() END WHERE id = ${f.id}`);
      await audit(db, by, "refund.sent", "refund", f.id, { amount: f.amount_paise, gateway: out.id });
    });
  } catch (e) {
    await asSystem((db) => db.run(sql`UPDATE refunds SET status = 'failed' WHERE id = ${f.id}`));
    throw e;
  }
}
