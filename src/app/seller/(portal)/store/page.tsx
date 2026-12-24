import Link from "next/link";
import { asPublic, sql } from "@/server/db";
import { requireSeller } from "@/server/session";
import { saveStore } from "@/actions/seller";
import { ActionForm, Area, Field, Submit } from "@/components/form";
import { siteLink } from "@/lib/sites";

export const metadata = { title: "Store profile" };
export default async function Page() {
  const s = await requireSeller(), r = await asPublic((db) => db.one<{ about: string; contact_person: string; email: string; phone: string; website: string | null }>(sql`SELECT * FROM sellers WHERE id = ${s.seller.id}`));
  return <><div className="between"><h1>Store profile</h1><Link href={siteLink(`/sellers/${s.seller.slug}`)}>View public page</Link></div><section className="panel narrow"><ActionForm action={saveStore}><Area name="about" label="About your store" required={false} rows={5} defaultValue={r.about} hint="Shown on your public page." /><div className="cols"><Field name="contactPerson" label="Contact person" defaultValue={r.contact_person} /><Field name="email" label="Business email" type="email" defaultValue={r.email} /><Field name="phone" label="Phone number" type="tel" defaultValue={r.phone} /><Field name="website" label="Website" type="url" required={false} defaultValue={r.website} /></div><p className="hint">Contact details are visible to the marketplace team only. To change your business name, address or GSTIN, contact support, because they were verified.</p><div><Submit>Save store profile</Submit></div></ActionForm></section></>;
}
