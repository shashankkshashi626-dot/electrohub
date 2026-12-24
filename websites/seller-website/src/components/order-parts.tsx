import Link from "next/link";
import type { SellerOrderDetail } from "@/server/orders";
import type { AddressInput } from "@/lib/schemas";
import { STATUS_LABEL } from "@/lib/order-state";
import { dateTime, inr, percent } from "@/lib/format";
import { External } from "./ui";
import { siteLink } from "@/lib/sites";

export const ShipTo = ({ a }: { a: AddressInput }) => <address style={{ fontStyle: "normal" }}>{a.fullName}<br />{a.line1}{a.line2 && <><br />{a.line2}</>}<br />{a.city}, {a.state} {a.pin}<br />{a.phone}</address>;
export const Items = ({ o }: { o: SellerOrderDetail }) => <div className="scroll"><table><caption className="sr">Items</caption><thead><tr><th scope="col">Item</th><th scope="col" className="num">Quantity</th><th scope="col" className="num">Price</th><th scope="col" className="num">Amount</th></tr></thead>
  <tbody>{o.items.map((i) => <tr key={i.id}><td><Link href={siteLink(`/products/${i.slug}`)}>{i.product_name}</Link><p className="small muted">{i.mpn}{i.sku && `, SKU ${i.sku}`}{i.tax_bps !== null && `, tax ${percent(i.tax_bps)}`}</p></td><td className="num">{i.quantity}</td><td className="num">{inr(i.unit_price_paise)}</td><td className="num">{inr(i.unit_price_paise * i.quantity)}</td></tr>)}</tbody></table></div>;
export const SellerTotals = ({ o }: { o: SellerOrderDetail }) => <dl className="totals"><div><dt>Items</dt><dd>{inr(o.subtotal_paise)}</dd></div><div><dt>{o.shipping_name}</dt><dd>{o.shipping_paise ? inr(o.shipping_paise) : "Free"}</dd></div>{o.tax_paise > 0 && <div><dt>{o.total_paise === o.subtotal_paise + o.shipping_paise ? "Tax included in prices" : "Tax"}</dt><dd>{inr(o.tax_paise)}</dd></div>}<div className="grand"><dt>Total</dt><dd>{inr(o.total_paise)}</dd></div></dl>;
export const History = ({ o }: { o: SellerOrderDetail }) => <ol className="timeline">{o.events.map((e, i) => <li key={i}><b>{STATUS_LABEL[e.status]}</b><p className="small muted">{dateTime(e.created_at)}</p>{e.note && <p className="small">{e.note}</p>}</li>)}</ol>;
export const Tracking = ({ o }: { o: SellerOrderDetail }) => o.shipment && <p>Shipped with {o.shipment.carrier}, tracking number <b>{o.shipment.tracking_number}</b>.{o.shipment.tracking_url && <> <External href={o.shipment.tracking_url}>Track the parcel</External></>}</p>;
