import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { asActor, sql } from "@/server/db";
import { env } from "@/server/env";
import { currentActor, requireUser } from "@/server/session";
import { PayButton } from "@/components/razorpay";
import { dateTime, inr } from "@/lib/format";
import { isOnline, offered } from "@/lib/payments";
import { getSettings } from "@/server/settings";

export const metadata: Metadata = { title: "Pay for your order", robots: { index: false } };
export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ with?: string }> }) {
  const { id } = await params, chosen = (await searchParams).with, methods = offered((await getSettings()).hiddenPay), { user } = await requireUser();
  if (!z.uuid().safeParse(id).success) notFound();
  const o = await asActor(await currentActor(), (db) => db.maybe<{ number: string; status: string; total_paise: number; payment_due_at: string | null; open: boolean }>(sql`SELECT number, status, total_paise, payment_due_at, payment_due_at > now() AS open FROM orders WHERE id = ${id} AND customer_id = ${user.id}`));
  if (!o) notFound();
  if (o.status !== "pending_payment") redirect(`/account/orders/${id}`);
  return (
    <div className="wrap page"><div className="panel auth stack"><h1>Pay for order {o.number}</h1><p className="price">{inr(o.total_paise)}</p>
      {o.open ? <><p>Your items are held until {dateTime(o.payment_due_at!)}.</p>{env.razorpay?.test && <p className="notice warn">Test mode is on. No real money moves.</p>}{env.razorpay && methods.length ? <PayButton methods={methods} chosen={isOnline(chosen) && methods.includes(chosen) ? chosen : methods[0]} orderId={id} amount={inr(o.total_paise)} /> : <p className="notice warn">Online payment is not set up right now.</p>}</> : <p className="notice warn">The time to pay for this order has passed and the items were released.</p>}
      <Link href={`/account/orders/${id}`}>View order</Link></div></div>
  );
}
