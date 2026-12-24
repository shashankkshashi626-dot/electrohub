"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { beginPayment, finishPayment } from "@/actions/shop";
import { ONLINE, type OnlineMethod, windowConfig } from "@/lib/payments";

type Result = { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string };
type Checkout = { open(): void; on(event: string, fn: () => void): void };
declare global { interface Window { Razorpay?: new (o: object) => Checkout } }
const load = () => new Promise<void>((ok, fail) => {
  if (window.Razorpay) return ok();
  const s = document.createElement("script");
  s.src = "https://checkout.razorpay.com/v1/checkout.js";
  s.onload = () => ok();
  s.onerror = () => fail(new Error("load"));
  document.head.append(s);
});
export function PayButton({ orderId, amount, methods, chosen }: { orderId: string; amount: string; methods: OnlineMethod[]; chosen: OnlineMethod }) {
  const router = useRouter(), [busy, setBusy] = useState(false), [error, setError] = useState(""), [method, setMethod] = useState(chosen);
  async function pay() {
    setBusy(true); setError("");
    const p = await beginPayment(orderId);
    if (!p.ok) { setError(p.message); setBusy(false); return; }
    try { await load(); } catch { setError("The payment window could not load. Check your connection and try again."); setBusy(false); return; }
    const box = new window.Razorpay!({
      key: p.key, order_id: p.providerOrderId, amount: p.amount, currency: "INR", name: "Ohmnest", description: `Order ${p.number}`,
      prefill: { name: p.name, email: p.email, contact: p.phone }, theme: { color: "#1E46E6" }, config: windowConfig(method, methods),
      modal: { ondismiss: () => setBusy(false) },
      handler: async (r: Result) => {
        const out = await finishPayment({ providerOrderId: r.razorpay_order_id, paymentId: r.razorpay_payment_id, signature: r.razorpay_signature });
        if (out.ok) router.replace(`/account/orders/${out.orderId}?placed=1`);
        else { setError(out.message); setBusy(false); }
      },
    });
    box.on("payment.failed", () => setError("The payment did not go through. You can try again."));
    box.open();
  }
  return <div className="stack" style={{ gap: 12 }}>
    {methods.length > 1 && <fieldset className="group"><legend>Pay with</legend><div className="choices">{methods.map((m) => <label className="choice" key={m}><input type="radio" name="method" checked={method === m} disabled={busy} onChange={() => setMethod(m)} /><b>{ONLINE[m][0]}</b></label>)}</div></fieldset>}
    <button className="btn" onClick={pay} disabled={busy} aria-busy={busy}>Pay {amount}</button>{error && <p className="form-message bad" role="alert">{error}</p>}</div>;
}
