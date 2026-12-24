import Link from "next/link";
import { asActor, sql } from "@/server/db";
import { currentActor, requireUser } from "@/server/session";
import { deleteAddress, saveAddress } from "@/actions/account";
import { ActionForm, Check, Field, Hidden, Select, Submit } from "@/components/form";
import { ShipTo } from "@/components/order-parts";
import { STATES } from "@/lib/india";

export const metadata = { title: "Saved addresses" };
type A = { id: string; label: string; fullName: string; phone: string; line1: string; line2: string | null; city: string; state: (typeof STATES)[number]; pin: string; is_default: boolean };
export default async function Page({ searchParams }: { searchParams: Promise<{ edit?: string }> }) {
  const { user } = await requireUser(), { edit } = await searchParams;
  const rows = await asActor(await currentActor(), (db) => db.many<A>(sql`SELECT id, label, full_name AS "fullName", phone, line1, line2, city, state, pin, is_default FROM addresses WHERE user_id = ${user.id} ORDER BY is_default DESC, created_at`));
  const e = rows.find((r) => r.id === edit);
  return <><h1>Saved addresses</h1><div className="split">{rows.map((a) => <section className="panel" key={a.id}><div className="between"><h2>{a.label}</h2>{a.is_default && <span className="pill">Default</span>}</div><ShipTo a={a} /><div className="row" style={{ marginTop: 12 }}><Link href={`/account/addresses?edit=${a.id}#form`}>Edit</Link><ActionForm action={deleteAddress} className="inline" confirm="Delete this address?"><Hidden id={a.id} /><Submit tone="link">Delete</Submit></ActionForm></div></section>)}</div>
    <section className="panel" id="form" key={e?.id ?? "new"}><h2>{e ? "Edit address" : "Add an address"}</h2><ActionForm action={saveAddress}><Hidden id={e?.id ?? ""} /><div className="cols"><Field name="label" label="Label" placeholder="Home, lab or office" defaultValue={e?.label} maxLength={40} /><Field name="fullName" label="Recipient's name" autoComplete="name" defaultValue={e?.fullName ?? user.name} /><Field name="phone" label="Mobile number" type="tel" autoComplete="tel" defaultValue={e?.phone} /></div>
      <Field name="line1" label="House, building and street" autoComplete="address-line1" defaultValue={e?.line1} /><Field name="line2" label="Area or landmark" required={false} autoComplete="address-line2" defaultValue={e?.line2} /><div className="cols"><Field name="city" label="City" autoComplete="address-level2" defaultValue={e?.city} /><Select name="state" label="State" options={STATES} defaultValue={e?.state} /><Field name="pin" label="PIN code" inputMode="numeric" maxLength={6} autoComplete="postal-code" defaultValue={e?.pin} /></div>
      <Check name="isDefault" label="Use this as my default address" defaultChecked={e?.is_default} /><div className="row"><Submit>Save address</Submit>{e && <Link href="/account/addresses">Cancel</Link>}</div></ActionForm></section></>;
}
