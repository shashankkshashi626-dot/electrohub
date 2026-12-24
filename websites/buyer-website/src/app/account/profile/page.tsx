import { asActor, sql } from "@/server/db";
import { currentActor, requireUser } from "@/server/session";
import { saveProfile } from "@/actions/account";
import { ActionForm, Field, Submit } from "@/components/form";

export const metadata = { title: "My profile" };
export default async function Page() {
  const { user } = await requireUser();
  const p = await asActor(await currentActor(), (db) => db.maybe<{ full_name: string; phone: string | null; organisation: string | null; gstin: string | null }>(sql`SELECT * FROM user_profiles WHERE user_id = ${user.id}`));
  return <><h1>My profile</h1><section className="panel narrow"><ActionForm action={saveProfile}><Field name="name" label="Full name" autoComplete="name" defaultValue={p?.full_name} /><Field name="phone" label="Mobile number" type="tel" autoComplete="tel" required={false} defaultValue={p?.phone} /><Field name="organisation" label="College or company" required={false} defaultValue={p?.organisation} /><Field name="gstin" label="GSTIN" required={false} maxLength={15} defaultValue={p?.gstin} hint="For business purchases." /><div><Submit>Save profile</Submit></div></ActionForm></section></>;
}
