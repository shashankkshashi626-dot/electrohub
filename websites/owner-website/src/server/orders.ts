import "server-only";
import { randomInt } from "node:crypto";
import { offered, type OnlineMethod } from "@/lib/payments";
import { commission, lineAmounts, sellerTotals, type TaxMode } from "@/lib/pricing";
import { allowedTransitions, type OrderActor, type SellerOrderStatus, STATUS_LABEL } from "@/lib/order-state";
import type { AddressInput } from "@/lib/schemas";
import { audit, type AuditActor, notify } from "./audit";
import { type CartLine, cartLines } from "./cart";
import { type Actor, asSystem, type Db, sql } from "./db";
import { UserError } from "./errors";
import { env } from "./env";
import { rateFor, readSettings } from "./settings";

export const PAYMENT_WINDOW_MINUTES = 30;
export type Method = { id: string; name: string; fee: number; freeOver: number | null; note: string };
export type QuoteGroup = {
  sellerId: string; seller: string; methods: Method[]; method: Method | null; lines: (CartLine & { taxBps: number | null })[];
  subtotal: number; tax: number; shipping: number; total: number;
};
export type Quote = { groups: QuoteGroup[]; subtotal: number; tax: number; shipping: number; total: number; saved: number; taxMode: TaxMode; problems: string[]; open: boolean; cod: boolean; online: OnlineMethod[] };

/** The only source of prices. The browser sends choices, never amounts that are trusted. */
export async function quoteCart(db: Db, actor: Actor, choices: Record<string, string> = {}): Promise<Quote> {
  const lines = await cartLines(db, actor), settings = await readSettings(db), problems: string[] = settings.ordersOpen ? [] : [settings.closedMessage];
  const groups: QuoteGroup[] = [];
  for (const l of lines) {
    if (!l.live) problems.push(`${l.name} from ${l.seller} is no longer for sale. Remove it to continue.`);
    else if (l.available < l.quantity) problems.push(l.available > 0 ? `Only ${l.available} of ${l.name} are in stock. Lower the quantity to continue.` : `${l.name} is out of stock. Remove it to continue.`);
    const taxBps = settings.taxMode === "off" ? null : await rateFor(db, "tax_rules", l.category_id);
    if (settings.taxMode !== "off" && taxBps === null) problems.push(`Tax has not been set up for ${l.name} yet, so it cannot be ordered.`);
    let g = groups.find((x) => x.sellerId === l.seller_id);
    if (!g) {
      const methods = await db.many<Method>(sql`SELECT id, name, fee_paise AS fee, free_over_paise AS "freeOver", note FROM shipping_methods WHERE seller_id = ${l.seller_id} AND active ORDER BY fee_paise, name`);
      g = { sellerId: l.seller_id, seller: l.seller, methods, method: methods.find((m) => m.id === choices[l.seller_id]) ?? methods[0] ?? null, lines: [], subtotal: 0, tax: 0, shipping: 0, total: 0 };
      groups.push(g);
    }
    g.lines.push({ ...l, taxBps });
  }
  for (const g of groups) {
    const t = sellerTotals(g.lines.map((l) => ({ unitPaise: l.price, quantity: l.quantity, taxBps: l.taxBps })), settings.taxMode, g.method && { feePaise: g.method.fee, freeOverPaise: g.method.freeOver });
    Object.assign(g, { subtotal: t.subtotal, tax: t.tax, shipping: t.shipping, total: t.total });
  }
  const sum = (k: "subtotal" | "tax" | "shipping" | "total") => groups.reduce((a, g) => a + g[k], 0);
  return { groups, subtotal: sum("subtotal"), tax: sum("tax"), shipping: sum("shipping"), total: sum("total"), saved: groups.flatMap((g) => g.lines).reduce((a, l) => a + (l.usual - l.price) * l.quantity, 0), taxMode: settings.taxMode, problems, open: settings.ordersOpen, cod: settings.codEnabled, online: env.razorpay ? offered(settings.hiddenPay) : [] };
}

const orderNumber = () => {
  const d = new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(2, 10).replace(/-/g, "");
  return `EH${d}-${Array.from({ length: 6 }, () => "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"[randomInt(32)]).join("")}`;
};
const countSale = (db: Db, productId: string, delta: number) =>
  db.run(sql`INSERT INTO product_sales (product_id, units) VALUES (${productId}, greatest(${delta}::int, 0)) ON CONFLICT (product_id) DO UPDATE SET units = greatest(product_sales.units + ${delta}::int, 0)`);
const event = (db: Db, sellerOrderId: string, status: string, note: string | null = null) =>
  db.run(sql`INSERT INTO seller_order_events (seller_order_id, status, note) VALUES (${sellerOrderId}, ${status}, ${note})`);

export type PlaceInput = {
  userId: string; email: string; contactName: string; contactPhone: string; address: AddressInput;
  choices: Record<string, string>; method: "razorpay" | "cod"; expectedTotal: number;
};
/** Validates, reserves stock and records the order in one transaction. */
export async function placeOrder(input: PlaceInput) {
  await expireUnpaidOrders();
  return asSystem(async (db) => {
    const actor: Actor = { role: "system", userId: input.userId };
    // Locking the cart makes a double click place one order: the second attempt finds an empty cart.
    await db.run(sql`SELECT 1 FROM carts WHERE user_id = ${input.userId} FOR UPDATE`);
    await db.run(sql`SELECT 1 FROM inventory WHERE seller_product_id IN (SELECT i.seller_product_id FROM cart_items i JOIN carts c ON c.id = i.cart_id WHERE c.user_id = ${input.userId}) ORDER BY seller_product_id FOR UPDATE`);
    const q = await quoteCart(db, actor, input.choices);
    if (!q.groups.length) throw new UserError("Your cart is empty. If you just placed this order, open My orders.");
    if (q.problems.length) throw new UserError(q.problems[0]);
    if (q.groups.some((g) => !g.method)) throw new UserError("One of the sellers has no delivery method right now.");
    if (input.method === "cod" ? !q.cod : !q.online.length) throw new UserError("This payment method is not available.");
    if (q.total !== input.expectedTotal) throw new UserError("A price or delivery charge changed while you were checking out. Review the new total and place the order again.");

    const online = input.method === "razorpay", number = orderNumber(), shipTo = JSON.stringify(input.address);
    const order = await db.one<{ id: string }>(sql`
      INSERT INTO orders (number, customer_id, status, payment_method, contact_name, contact_email, contact_phone, ship_to, subtotal_paise, shipping_paise, tax_paise, tax_mode, total_paise, payment_due_at)
      VALUES (${number}, ${input.userId}, ${online ? "pending_payment" : "placed"}, ${input.method}, ${input.contactName}, ${input.email}, ${input.contactPhone}, ${shipTo}::jsonb,
        ${q.subtotal}, ${q.shipping}, ${q.tax}, ${q.taxMode}, ${q.total}, CASE WHEN ${online} THEN now() + make_interval(mins => ${PAYMENT_WINDOW_MINUTES}) END) RETURNING id`);
    for (const g of q.groups) {
      let fee: number | null = null;
      const rates = await Promise.all([...new Set(g.lines.map((l) => l.category_id))].map(async (c) => [c, await rateFor(db, "commission_rules", c)] as const));
      const rateOf = new Map(rates);
      for (const l of g.lines) { const c = commission(l.price * l.quantity, rateOf.get(l.category_id) ?? null); if (c !== null) fee = (fee ?? 0) + c; }
      const bps = rates.length === 1 ? rates[0][1] : null;
      const so = await db.one<{ id: string }>(sql`
        INSERT INTO seller_orders (order_id, order_number, seller_id, customer_id, status, payment_method, ship_to, shipping_name, subtotal_paise, shipping_paise, tax_paise, total_paise, commission_bps, commission_paise)
        VALUES (${order.id}, ${number}, ${g.sellerId}, ${input.userId}, ${online ? "awaiting_payment" : "new"}, ${input.method}, ${shipTo}::jsonb, ${g.method!.name}, ${g.subtotal}, ${g.shipping}, ${g.tax}, ${g.total}, ${bps}, ${fee}) RETURNING id`);
      await event(db, so.id, online ? "awaiting_payment" : "new");
      for (const l of g.lines) {
        const amounts = lineAmounts({ unitPaise: l.price, quantity: l.quantity, taxBps: l.taxBps }, q.taxMode);
        await db.run(sql`INSERT INTO order_items (order_id, seller_order_id, seller_id, customer_id, seller_product_id, product_id, product_name, mpn, sku, unit_price_paise, quantity, tax_bps, tax_paise, line_total_paise)
          VALUES (${order.id}, ${so.id}, ${g.sellerId}, ${input.userId}, ${l.offer_id}, ${l.product_id}, ${l.name}, ${l.mpn}, ${l.sku}, ${l.price}, ${l.quantity}, ${l.taxBps}, ${amounts.tax}, ${amounts.total})`);
        await db.run(sql`UPDATE inventory SET reserved = reserved + ${l.quantity}, updated_at = now() WHERE seller_product_id = ${l.offer_id}`);
        if (!online) await countSale(db, l.product_id, l.quantity);
      }
      if (!online) await tellSeller(db, g.sellerId, so.id, number);
    }
    if (!online) await db.run(sql`INSERT INTO payments (order_id, customer_id, provider, amount_paise, status) VALUES (${order.id}, ${input.userId}, 'cod', ${q.total}, 'created')`);
    await db.run(sql`DELETE FROM cart_items i USING carts c WHERE c.id = i.cart_id AND c.user_id = ${input.userId}`);
    await audit(db, { id: input.userId, email: input.email }, "order.placed", "order", order.id, { number, total: q.total, method: input.method });
    return { id: order.id, number, online };
  });
}
async function tellSeller(db: Db, sellerId: string, sellerOrderId: string, number: string) {
  const { user_id } = await db.one<{ user_id: string }>(sql`SELECT user_id FROM sellers WHERE id = ${sellerId}`);
  await notify(db, user_id, `New order ${number}`, "Accept or decline it from your order list.", `/seller/orders/${sellerOrderId}`);
}

/** Called only after a payment has been verified on the server. */
export async function confirmPaid(db: Db, orderId: string) {
  const changed = await db.maybe<{ number: string }>(sql`UPDATE orders SET status = 'placed', payment_due_at = NULL WHERE id = ${orderId} AND status = 'pending_payment' RETURNING number`);
  if (!changed) return false;
  for (const so of await db.many<{ id: string; seller_id: string }>(sql`UPDATE seller_orders SET status = 'new' WHERE order_id = ${orderId} AND status = 'awaiting_payment' RETURNING id, seller_id`)) {
    await event(db, so.id, "new");
    await tellSeller(db, so.seller_id, so.id, changed.number);
  }
  for (const i of await db.many<{ product_id: string; quantity: number }>(sql`SELECT product_id, quantity FROM order_items WHERE order_id = ${orderId}`)) await countSale(db, i.product_id, i.quantity);
  return true;
}

/** Releases stock held by online orders that were never paid. */
export async function expireUnpaidOrders() {
  return asSystem(async (db) => {
    const due = await db.many<{ id: string }>(sql`SELECT id FROM orders WHERE status = 'pending_payment' AND payment_due_at < now() ORDER BY id LIMIT 50 FOR UPDATE SKIP LOCKED`);
    for (const o of due)
      for (const so of await db.many<{ id: string }>(sql`SELECT id FROM seller_orders WHERE order_id = ${o.id} AND status = 'awaiting_payment'`))
        await applyTransition(db, so.id, "cancelled", "admin", null, { reason: "Payment was not completed in time" });
    return due.length;
  });
}

type Extra = { reason?: string | null; carrier?: string; tracking?: string; trackingUrl?: string | null };
/** One place for every status change: checks the rule, moves stock, opens refunds, notifies and logs. */
export async function applyTransition(db: Db, sellerOrderId: string, to: SellerOrderStatus, as: OrderActor, by: AuditActor, extra: Extra = {}, sellerId?: string, customerId?: string) {
  const so = await db.maybe<{ id: string; order_id: string; order_number: string; seller_id: string; customer_id: string; status: SellerOrderStatus; total_paise: number; delivered_at: Date | null; payout_id: string | null; seller_user: string; seller: string }>(sql`
    SELECT so.*, s.user_id AS seller_user, s.business_name AS seller FROM seller_orders so JOIN sellers s ON s.id = so.seller_id WHERE so.id = ${sellerOrderId} FOR UPDATE OF so`);
  if (!so || (sellerId && so.seller_id !== sellerId) || (customerId && so.customer_id !== customerId)) throw new UserError("This order was not found.");
  if (!allowedTransitions(so.status, as).includes(to)) throw new UserError(`This order is ${STATUS_LABEL[so.status].toLowerCase()}, so it cannot be changed to ${STATUS_LABEL[to].toLowerCase()}.`);
  const reason = extra.reason?.trim() || null;
  if (["return_requested"].includes(to) || (to === "cancelled" && as !== "customer") || (so.status === "return_requested" && to === "delivered"))
    if (!reason) throw new UserError("Give a reason.", { reason: "Give a reason." });
  if (to === "return_requested") {
    const { returnWindowDays } = await readSettings(db);
    if (returnWindowDays !== null && so.delivered_at && Date.now() > new Date(so.delivered_at).getTime() + returnWindowDays * 86400_000)
      throw new UserError(`The ${returnWindowDays}-day return window for this order has closed.`);
  }
  const items = await db.many<{ offer: string; product_id: string; quantity: number }>(sql`SELECT seller_product_id AS offer, product_id, quantity FROM order_items WHERE seller_order_id = ${so.id} ORDER BY seller_product_id`);
  if (to === "shipped") {
    if (!extra.carrier || !extra.tracking) throw new UserError("Enter the carrier and tracking number.");
    await db.run(sql`INSERT INTO shipments (seller_order_id, carrier, tracking_number, tracking_url) VALUES (${so.id}, ${extra.carrier}, ${extra.tracking}, ${extra.trackingUrl ?? null})`);
    for (const i of items) await db.run(sql`UPDATE inventory SET quantity = quantity - ${i.quantity}, reserved = reserved - ${i.quantity}, updated_at = now() WHERE seller_product_id = ${i.offer}`);
  }
  if (to === "cancelled") for (const i of items) await db.run(sql`UPDATE inventory SET reserved = reserved - ${i.quantity}, updated_at = now() WHERE seller_product_id = ${i.offer}`);
  if ((to === "cancelled" && so.status !== "awaiting_payment") || to === "returned") for (const i of items) await countSale(db, i.product_id, -i.quantity);
  await db.run(sql`UPDATE seller_orders SET status = ${to}, reason = coalesce(${reason}, reason), delivered_at = CASE WHEN ${to === "delivered" && so.status === "shipped"} THEN now() ELSE delivered_at END WHERE id = ${so.id}`);
  await event(db, so.id, to, reason);
  if (to === "cancelled" || to === "returned") {
    await openRefund(db, so.order_id, so.id, so.customer_id, so.total_paise, reason ?? (to === "returned" ? "Item returned" : "Cancelled by the customer"));
    await db.run(sql`UPDATE orders o SET status = 'cancelled', payment_due_at = NULL WHERE id = ${so.order_id} AND NOT EXISTS (SELECT 1 FROM seller_orders x WHERE x.order_id = o.id AND x.status <> 'cancelled')`);
  }
  if (as !== "customer") await notify(db, so.customer_id, `Order ${so.order_number}: ${STATUS_LABEL[to].toLowerCase()}`, reason ?? `Update from ${so.seller}.`, `/account/orders/${so.order_id}`);
  else if (so.status !== "awaiting_payment") await notify(db, so.seller_user, `Order ${so.order_number}: ${STATUS_LABEL[to].toLowerCase()}`, reason ?? "Changed by the customer.", `/seller/orders/${so.id}`);
  await audit(db, by, `order.${to}`, "seller_order", so.id, { from: so.status, as, reason });
}
/** Only money that was actually received can be refunded. */
export async function openRefund(db: Db, orderId: string, sellerOrderId: string | null, customerId: string, amount: number, reason: string) {
  const pay = await db.maybe<{ id: string }>(sql`SELECT id FROM payments WHERE order_id = ${orderId} AND status = 'captured'`);
  if (pay && amount > 0) await db.run(sql`INSERT INTO refunds (payment_id, order_id, seller_order_id, customer_id, amount_paise, reason) VALUES (${pay.id}, ${orderId}, ${sellerOrderId}, ${customerId}, ${amount}, ${reason}) ON CONFLICT DO NOTHING`);
}

export type OrderRow = { id: string; number: string; status: string; payment_method: string; total_paise: number; created_at: string; items: number; sellers: string[]; statuses: string[] };
export const customerOrders = (db: Db, userId: string, max = 100) => db.many<OrderRow>(sql`
  SELECT o.id, o.number, o.status, o.payment_method, o.total_paise, o.created_at, (SELECT sum(quantity) FROM order_items i WHERE i.order_id = o.id) AS items,
    array_agg(s.business_name ORDER BY s.business_name) AS sellers, array_agg(so.status ORDER BY s.business_name) AS statuses
  FROM orders o JOIN seller_orders so ON so.order_id = o.id JOIN sellers s ON s.id = so.seller_id WHERE o.customer_id = ${userId} GROUP BY o.id ORDER BY o.created_at DESC LIMIT ${max}`);

export type SellerOrderDetail = {
  id: string; order_id: string; order_number: string; seller_id: string; seller: string; seller_slug: string; customer_id: string; status: SellerOrderStatus; payment_method: string; ship_to: AddressInput; shipping_name: string;
  subtotal_paise: number; shipping_paise: number; tax_paise: number; total_paise: number; commission_bps: number | null; commission_paise: number | null; reason: string | null; created_at: string;
  items: { id: string; product_name: string; mpn: string; sku: string | null; slug: string; unit_price_paise: number; quantity: number; tax_bps: number | null; tax_paise: number; line_total_paise: number; reviewed: boolean }[];
  shipment: { carrier: string; tracking_number: string; tracking_url: string | null; shipped_at: string } | null;
  invoice: { id: string; invoice_number: string } | null; events: { status: string; note: string | null; created_at: string }[];
};
/** Row-level security decides which rows come back for the current actor. */
export async function sellerOrderDetails(db: Db, by: { orderId?: string; id?: string }): Promise<SellerOrderDetail[]> {
  const rows = await db.many<SellerOrderDetail>(sql`SELECT so.*, s.business_name AS seller, s.slug AS seller_slug FROM seller_orders so JOIN sellers s ON s.id = so.seller_id
    WHERE ${by.id ? sql`so.id = ${by.id}` : sql`so.order_id = ${by.orderId}`} ORDER BY s.business_name`);
  for (const r of rows) {
    r.items = await db.many(sql`SELECT i.*, p.slug, EXISTS (SELECT 1 FROM reviews v WHERE v.order_item_id = i.id) AS reviewed FROM order_items i JOIN products p ON p.id = i.product_id WHERE i.seller_order_id = ${r.id} ORDER BY i.product_name`);
    r.shipment = await db.maybe(sql`SELECT carrier, tracking_number, tracking_url, shipped_at FROM shipments WHERE seller_order_id = ${r.id}`);
    r.invoice = await db.maybe(sql`SELECT id, invoice_number FROM invoices WHERE seller_order_id = ${r.id}`);
    r.events = await db.many(sql`SELECT status, note, created_at FROM seller_order_events WHERE seller_order_id = ${r.id} ORDER BY id`);
  }
  return rows;
}
