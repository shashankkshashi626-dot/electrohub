"use client";
import { type ReactNode, useState } from "react";
import type { Quote } from "@/server/orders";
import { submitOrder } from "@/actions/shop";
import { inr } from "@/lib/format";
import { STATES } from "@/lib/india";
import { ONLINE, ONLINE_METHODS } from "@/lib/payments";
import { ActionForm, Check, Field, Select, Submit } from "./form";
import { Totals } from "./totals";

/** The default address comes first. */
type Address = { id: string; label: string; text: string };
/** Shows a running total. The server recalculates everything and refuses the order if its total differs. */
export function CheckoutForm({ quote, addresses, contact, test, preview, review }: { quote: Quote; addresses: Address[]; contact: { name: string; email: string; phone: string }; test: boolean; preview: boolean; review: ReactNode }) {
  const [ship, setShip] = useState<Record<string, string>>(Object.fromEntries(quote.groups.map((g) => [g.sellerId, g.method?.id ?? ""])));
  const first = addresses[0]?.id ?? "new", [address, setAddress] = useState(first), [seen, setSeen] = useState(first);
  // "Deliver to" in the header can change the default address while this page is open.
  if (first !== seen) { setSeen(first); setAddress(first); }
  const shipping = quote.groups.reduce((sum, g) => {
    const m = g.methods.find((x) => x.id === ship[g.sellerId]);
    return sum + (!m || (m.freeOver !== null && g.subtotal >= m.freeOver) ? 0 : m.fee);
  }, 0);
  const total = quote.total - quote.shipping + shipping, none = !quote.cod && !quote.online.length;
  return (
    <ActionForm action={submitOrder} className="checkout">
      <ol className="steps">
        <li className="panel"><h2>Customer information</h2><div className="cols"><Field name="contactName" label="Full name" autoComplete="name" defaultValue={contact.name} /><Field name="contactPhone" label="Mobile number" type="tel" autoComplete="tel" defaultValue={contact.phone} /><Field name="contactEmail" label="Email" type="email" autoComplete="email" defaultValue={contact.email} /></div></li>
        <li className="panel"><h2>Shipping address</h2>
          {addresses.length > 0 && <div className="choices" style={{ marginBottom: 14 }}>{addresses.map((a) => <label className="choice" key={a.id}><input type="radio" name="addressId" value={a.id} checked={address === a.id} onChange={() => setAddress(a.id)} /><span><b>{a.label}</b><br /><span className="small">{a.text}</span></span></label>)}
            <label className="choice"><input type="radio" name="addressId" value="new" checked={address === "new"} onChange={() => setAddress("new")} /><b>Use a new address</b></label></div>}
          {address === "new" && <div className="form"><div className="cols"><Field name="fullName" label="Recipient's name" autoComplete="shipping name" defaultValue={contact.name} /><Field name="phone" label="Recipient's mobile number" type="tel" autoComplete="shipping tel" defaultValue={contact.phone} /></div><Field name="line1" label="House, building and street" autoComplete="shipping address-line1" /><Field name="line2" label="Area or landmark" required={false} autoComplete="shipping address-line2" />
            <div className="cols"><Field name="city" label="City" autoComplete="shipping address-level2" /><Select name="state" label="State" options={STATES} /><Field name="pin" label="PIN code" inputMode="numeric" maxLength={6} autoComplete="shipping postal-code" /></div><Check name="saveAddress" label="Save this address to my account" defaultChecked /></div>}
        </li>
        <li className="panel"><h2>Delivery method</h2><div className="stack">{quote.groups.map((g) => <fieldset className="group" key={g.sellerId}><legend>Items from {g.seller}</legend><div className="choices">{g.methods.map((m) => <label className="choice" key={m.id}><input type="radio" name={`ship_${g.sellerId}`} value={m.id} checked={ship[g.sellerId] === m.id} onChange={() => setShip({ ...ship, [g.sellerId]: m.id })} /><span><b>{m.name}</b>, {m.fee === 0 || (m.freeOver !== null && g.subtotal >= m.freeOver) ? "free" : inr(m.fee)}{m.note && <><br /><span className="small muted">{m.note}</span></>}</span></label>)}</div></fieldset>)}</div></li>
        <li className="panel"><h2>Order review</h2>{review}</li>
        <li className="panel"><h2>Payment</h2>
          {none ? <p className="notice warn">This marketplace has not enabled a payment method yet, so orders cannot be placed.</p> : <fieldset className="group"><legend className="sr">Payment method</legend><div className="choices">
            {quote.online.map((m, i) => <label className="choice" key={m}><input type="radio" name="payment" value={m} defaultChecked={i === 0} /><span><b>{ONLINE[m][0]}</b><br /><span className="small muted">{ONLINE[m][1]}</span></span></label>)}
            {quote.cod && <label className="choice"><input type="radio" name="payment" value="cod" defaultChecked={!quote.online.length} /><span><b>Cash on delivery</b><br /><span className="small muted">Pay each seller&apos;s courier when the items arrive.</span></span></label>}</div></fieldset>}
          {test && quote.online.length > 0 && <p className="hint" style={{ marginTop: 10 }}>Test mode: no real money moves.</p>}
          {preview && <div className="choices" style={{ marginTop: 8 }}>{ONLINE_METHODS.map((m) => <label className="choice off" key={m}><input type="radio" disabled /><span><b>{ONLINE[m][0]}</b><br /><span className="small muted">{ONLINE[m][1]}</span></span></label>)}
            <p className="hint">Not connected yet. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET to .env. Customers never see these until then.</p></div>}
        </li>
      </ol>
      <aside className="panel summary"><h2>Order summary</h2><Totals q={{ ...quote, shipping, total }} /><input type="hidden" name="expectedTotal" value={total} readOnly /><div style={{ marginTop: 16, display: "grid" }}><Submit disabled={none || quote.problems.length > 0}>Place order</Submit></div></aside>
    </ActionForm>
  );
}
