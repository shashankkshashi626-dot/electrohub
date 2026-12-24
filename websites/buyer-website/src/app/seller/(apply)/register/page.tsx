import Link from "next/link";
import { redirect } from "next/navigation";
import { asPublic, sql } from "@/server/db";
import { getCategories } from "@/server/catalogue";
import { requireUser } from "@/server/session";
import { apply } from "@/actions/seller";
import { ActionForm, Check, Field, FileField, Select, Submit } from "@/components/form";
import { STATES } from "@/lib/india";
import { BUSINESS_TYPES } from "@/lib/seller";

export const metadata = { title: "Supplier registration" };
type Old = { business_name: string; contact_person: string; email: string; phone: string; address: string; city: string; state: string; pin: string; gstin: string | null; business_type: string; website: string | null; cats: string[] };
export default async function Page() {
  const s = await requireUser();
  if (s.seller && s.seller.status !== "rejected") redirect("/seller/verification");
  const [categories, old] = await Promise.all([getCategories(), asPublic((db) => db.maybe<Old>(sql`SELECT s.*, ARRAY(SELECT category_id::text FROM seller_categories c WHERE c.seller_id = s.id) AS cats FROM sellers s WHERE s.user_id = ${s.user.id}`))]);
  return (
    <div className="wrap page stack" style={{ maxWidth: 900 }}><div><h1>Supplier registration</h1><p className="lead" style={{ marginTop: 8 }}>An administrator reviews every application. You are logged in as {s.user.email}, and this account will manage the store.</p></div>
      <ActionForm action={apply} className="stack">
        <section className="panel form"><h2>Business details</h2><div className="cols"><Field name="businessName" label="Business name" autoComplete="organization" defaultValue={old?.business_name} /><Select name="businessType" label="Business type" options={BUSINESS_TYPES} defaultValue={old?.business_type} /><Field name="gstin" label="GSTIN" required={false} maxLength={15} hint="Enter it if your business is registered for GST." defaultValue={old?.gstin} /><Field name="website" label="Business website" type="url" required={false} placeholder="https://" defaultValue={old?.website} /></div></section>
        <section className="panel form"><h2>Contact</h2><div className="cols"><Field name="contactPerson" label="Contact person" autoComplete="name" defaultValue={old?.contact_person ?? s.user.name} /><Field name="email" label="Business email" type="email" autoComplete="email" defaultValue={old?.email ?? s.user.email} /><Field name="phone" label="Phone number" type="tel" autoComplete="tel" defaultValue={old?.phone} /></div></section>
        <section className="panel form"><h2>Business address</h2><Field name="address" label="Address" autoComplete="street-address" defaultValue={old?.address} /><div className="cols"><Field name="city" label="City" defaultValue={old?.city} /><Select name="state" label="State" options={STATES} defaultValue={old?.state} /><Field name="pin" label="PIN code" inputMode="numeric" maxLength={6} defaultValue={old?.pin} /></div></section>
        <section className="panel"><fieldset className="group"><legend><h2>Product categories</h2></legend><div className="checks">{categories.map((c) => <Check key={c.id} name="categories" value={c.id} label={c.name} defaultChecked={old?.cats.includes(c.id)} />)}</div></fieldset></section>
        <section className="panel form"><h2>Verification documents</h2><p className="hint">PDF, PNG or JPG, up to 4 MB in total. Large photos are made smaller for you. Only you and marketplace administrators can open them. After an error, choose the files again.</p><FileField name="registration" label="Proof of business" accept=".pdf,.png,.jpg,.jpeg" multiple hint="GST certificate, incorporation certificate, Udyam registration or shop licence." /><FileField name="authorisation" label="Authorisation letters" accept=".pdf,.png,.jpg,.jpeg" multiple required={false} hint="Needed only if you present yourself as an authorised distributor." /></section>
        <section className="panel form"><Check name="confirm" label="These details are correct and I am allowed to act for this business." /><p className="small muted">See the <Link href="/terms">terms</Link> and <Link href="/privacy">privacy policy</Link>.</p><div><Submit>Send application</Submit></div></section>
      </ActionForm></div>
  );
}
