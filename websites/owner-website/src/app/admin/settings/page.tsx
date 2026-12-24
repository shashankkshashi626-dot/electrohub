import { adminDb } from "@/server/admin-db";
import { env } from "@/server/env";
import { mailConfigured } from "@/server/mail";
import { readSettings } from "@/server/settings";
import { savePlatform } from "@/actions/admin";
import { ONLINE, ONLINE_METHODS } from "@/lib/payments";
import { ActionForm, Check, Field, Select, Submit } from "@/components/form";

export const metadata = { title: "Platform settings" };
export default async function Page() {
  const s = await adminDb(readSettings), r = env.razorpay, s3 = !!process.env.S3_BUCKET;
  return <><h1>Platform settings</h1>
    <section className="panel"><h2>Connected services</h2><p className="muted" style={{ marginBottom: 12 }}>These are set with environment variables on the server, so secrets never appear here.</p><dl className="facts"><dt>Razorpay</dt><dd>{r ? (r.test ? "Connected in test mode" : "Connected, live payments") : "Not connected. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET."}{r && !r.webhook && " Webhook secret missing: set RAZORPAY_WEBHOOK_SECRET."}</dd><dt>Email</dt><dd>{mailConfigured() ? "Connected" : "Not connected. Set SMTP_URL and MAIL_FROM."}</dd><dt>File storage</dt><dd>{s3 ? "Object storage" : "Local disk. Use object storage when you deploy to a serverless host."}</dd></dl></section>
    <ActionForm action={savePlatform} className="stack"><section className="panel form"><h2>Contact details</h2><div className="cols"><Field name="supportEmail" label="Support email" type="email" required={false} defaultValue={s.supportEmail} /><Field name="supportPhone" label="Support phone" required={false} defaultValue={s.supportPhone} /></div><Field name="businessAddress" label="Business address" required={false} defaultValue={s.businessAddress} /></section>
      <section className="panel form"><h2>Payment methods</h2><Check name="codEnabled" label="Offer cash on delivery" defaultChecked={s.codEnabled} />
        <fieldset className="group"><legend>Online payments</legend>{ONLINE_METHODS.map((m) => <Check key={m} name="payMethods" value={m} label={ONLINE[m][0]} defaultChecked={!s.hiddenPay.includes(m)} />)}</fieldset>
        <p className="hint">{r ? "Each method must also be active in your Razorpay account." : <>Customers see these after you connect Razorpay. Create an account at <a href="https://dashboard.razorpay.com/signup" target="_blank" rel="noreferrer">dashboard.razorpay.com</a>, then add its keys to .env.</>}</p></section>
      <section className="panel form"><h2>Orders</h2><div className="cols"><Select name="taxMode" label="Tax calculation" defaultValue={s.taxMode} options={[{ value: "off", label: "Off: no tax is calculated" }, { value: "inclusive", label: "Seller prices include tax" }, { value: "exclusive", label: "Tax is added to seller prices" }]} hint="Set rates under Commission and tax. Get professional advice first." /><Field name="returnWindowDays" label="Return window in days" type="number" min={0} required={false} defaultValue={s.returnWindowDays} hint="Leave empty to accept requests at any time. The seller still reviews each one." /></div></section><div><Submit>Save settings</Submit></div></ActionForm></>;
}
