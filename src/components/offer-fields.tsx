import { paiseToRupees } from "@/lib/format";
import { Area, Field } from "./form";

export const OfferFields = ({ o }: { o?: { sku: string | null; price_paise: number; quantity: number; low_stock_threshold: number; seller_note: string } }) => <>
  <div className="cols"><Field name="price" label="Price per unit (₹)" inputMode="decimal" defaultValue={o && paiseToRupees(o.price_paise)} /><Field name="quantity" label="Stock quantity" type="number" min={0} defaultValue={o?.quantity ?? 0} /><Field name="sku" label="Your SKU" required={false} maxLength={60} defaultValue={o?.sku} /><Field name="lowStock" label="Low-stock alert at" type="number" min={0} defaultValue={o?.low_stock_threshold ?? 0} hint="You see an alert when available stock reaches this number." /></div>
  <Area name="note" label="Note for buyers" required={false} rows={2} defaultValue={o?.seller_note} hint="For example: variant, grade, packaging or what is in the box." /></>;
