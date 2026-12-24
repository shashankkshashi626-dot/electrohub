import { asActor, sql } from "@/server/db";
import { sellerFigures } from "@/server/sellers";
import { currentActor, requireSeller } from "@/server/session";
import { savePayout } from "@/actions/seller";
import { ActionForm, Field, Submit } from "@/components/form";
import { Stats, Table } from "@/components/ui";
import { date, inr } from "@/lib/format";

export const metadata = { title: "Payouts" };
export default async function Page() {
  const s = await requireSeller();
  const d = await asActor(await currentActor(), async (db) => ({ f: await sellerFigures(db, s.seller.id), a: await db.maybe<{ holder_name: string; bank_name: string; ifsc: string; account_last4: string; updated_at: string }>(sql`SELECT holder_name, bank_name, ifsc, account_last4, updated_at FROM seller_payout_accounts WHERE seller_id = ${s.seller.id}`), rows: await db.many<{ id: string; amount_paise: number; reference: string; created_at: string }>(sql`SELECT * FROM payouts WHERE seller_id = ${s.seller.id} ORDER BY created_at DESC`) }));
  return <><h1>Payouts</h1><Stats items={[{ label: "Due to you", value: inr(d.f.payable) }, { label: "Paid so far", value: inr(d.f.paid) }, { label: "Commission on delivered orders", value: inr(d.f.commission) }]} /><p className="small muted">The amount due covers delivered orders that customers paid online, after commission. Cash on delivery goes to you directly.</p>
    <h2>Payout history</h2><Table caption="Payout history" head={["Date", "Bank reference", ["Amount", "num"]]} empty="No payouts recorded yet." rows={d.rows.map((r) => ({ key: r.id, cells: [date(r.created_at), r.reference, inr(r.amount_paise)] }))} />
    <section className="panel narrow"><h2>Payout account</h2>{d.a && <p style={{ marginBottom: 14 }}>{d.a.holder_name}, {d.a.bank_name} ({d.a.ifsc}), account ending in <b>{d.a.account_last4}</b>. Updated {date(d.a.updated_at)}.</p>}<ActionForm action={savePayout} resetOnSuccess><Field name="holder" label="Account holder" autoComplete="off" /><div className="cols"><Field name="bank" label="Bank name" autoComplete="off" /><Field name="ifsc" label="IFSC" maxLength={11} autoComplete="off" /><Field name="account_number" label="Account number" inputMode="numeric" autoComplete="off" /><Field name="account_number_repeat" label="Repeat account number" inputMode="numeric" autoComplete="off" /></div><p className="hint">The number is stored encrypted. Afterwards only its last four digits are shown.</p><div><Submit>{d.a ? "Replace payout account" : "Save payout account"}</Submit></div></ActionForm></section></>;
}
