import { asActor, sql } from "@/server/db";
import { currentActor, requireSeller } from "@/server/session";
import { saveMethod } from "@/actions/seller";
import { ActionForm, Check, Field, Hidden, Submit } from "@/components/form";
import { paiseToRupees } from "@/lib/format";

export const metadata = { title: "Delivery and settings" };
type M = { id: string; name: string; fee_paise: number; free_over_paise: number | null; note: string; active: boolean };
const Fields = ({ m }: { m?: M }) => <div className="cols"><Field name="name" label="Name shown to customers" maxLength={80} placeholder="Standard delivery" defaultValue={m?.name} /><Field name="fee" label="Charge per order (₹)" inputMode="decimal" defaultValue={m && paiseToRupees(m.fee_paise)} /><Field name="freeOver" label="Free when items total at least (₹)" inputMode="decimal" required={false} defaultValue={m?.free_over_paise && paiseToRupees(m.free_over_paise)} /><Field name="note" label="Note" required={false} maxLength={160} hint="Only promise what you can deliver." defaultValue={m?.note} /></div>;
export default async function Page() {
  const s = await requireSeller(), rows = await asActor(await currentActor(), (db) => db.many<M>(sql`SELECT * FROM shipping_methods WHERE seller_id = ${s.seller.id} ORDER BY active DESC, fee_paise`));
  return <><div><h1>Delivery and settings</h1><p className="muted" style={{ marginTop: 6 }}>Customers choose one of your active methods at checkout. Without one, your offers stay hidden.</p></div>
    {rows.map((m) => <section className="panel" key={m.id}><h2>{m.name}</h2><ActionForm action={saveMethod}><Hidden id={m.id} /><Fields m={m} /><Check name="active" label="Offer this method to customers" defaultChecked={m.active} /><div><Submit tone="blue" small>Save method</Submit></div></ActionForm></section>)}
    <section className="panel"><h2>Add a delivery method</h2><ActionForm action={saveMethod} resetOnSuccess><Fields /><div><Submit>Add method</Submit></div></ActionForm></section></>;
}
