import { requireSeller } from "@/server/session";
import { PERIODS } from "@/server/reports";

export const metadata = { title: "Seller reports" };
export default async function Page() {
  await requireSeller();
  return <><h1>Reports</h1><section className="panel stack"><h2>Order lines</h2><p>One row for each product in each order, with quantity, price, tax and delivery state. Open the file in any spreadsheet.</p><div className="row">{PERIODS.map(([d, l]) => <a key={d} className="btn plain" href={`/seller/reports/export?days=${d}`} download>Last {l}</a>)}</div></section></>;
}
