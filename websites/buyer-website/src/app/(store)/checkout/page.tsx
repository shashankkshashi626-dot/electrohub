import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { asActor, sql } from "@/server/db";
import { env } from "@/server/env";
import { quoteCart } from "@/server/orders";
import { currentActor, requireUser } from "@/server/session";
import { CheckoutForm } from "@/components/checkout-form";
import { inr } from "@/lib/format";

export const metadata: Metadata = { title: "Checkout", robots: { index: false } };
export default async function Page() {
  const { user } = await requireUser(), actor = await currentActor();
  const { quote, addresses, phone } = await asActor(actor, async (db) => ({
    quote: await quoteCart(db, actor),
    addresses: await db.many<{ id: string; label: string; text: string }>(sql`SELECT id, label, concat_ws(', ', full_name, line1, line2, city, state || ' ' || pin) AS text FROM addresses WHERE user_id = ${user.id} ORDER BY is_default DESC, created_at`),
    phone: (await db.maybe<{ phone: string | null }>(sql`SELECT phone FROM user_profiles WHERE user_id = ${user.id}`))?.phone ?? "",
  }));
  if (!quote.groups.length) redirect("/cart");
  return (
    <div className="wrap page stack"><h1>Checkout</h1>
      {quote.problems.map((p) => <p key={p} className="notice warn" role="alert">{p} <Link href="/cart">Go to your cart</Link></p>)}
      <CheckoutForm quote={quote} addresses={addresses} contact={{ name: user.name, email: user.email, phone }} test={!!env.razorpay?.test} preview={!env.razorpay && process.env.NODE_ENV === "development"}
        review={<ul className="list">{quote.groups.flatMap((g) => g.lines).map((l) => <li key={l.offer_id} className="between"><span>{l.quantity} × {l.name}<br /><span className="small muted">{l.mpn}, sold by {l.seller}</span></span><b>{inr(l.price * l.quantity)}</b></li>)}</ul>} />
    </div>
  );
}
