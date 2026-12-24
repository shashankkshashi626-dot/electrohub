import type { Quote } from "@/server/orders";
import { inr } from "@/lib/format";

export function Totals({ q, estimate }: { q: Pick<Quote, "subtotal" | "shipping" | "tax" | "total" | "taxMode"> & { saved?: number }; estimate?: boolean }) {
  return (
    <dl className="totals">
      <div><dt>Items</dt><dd>{inr(q.subtotal)}</dd></div>
      <div><dt>Delivery{estimate ? " (lowest option)" : ""}</dt><dd>{q.shipping ? inr(q.shipping) : "Free"}</dd></div>
      {q.taxMode === "exclusive" && <div><dt>Tax</dt><dd>{inr(q.tax)}</dd></div>}
      <div className="grand"><dt>Total</dt><dd>{inr(q.total)}</dd></div>
      {!!q.saved && <div className="saved"><dt>You save with offers</dt><dd>{inr(q.saved)}</dd></div>}
      {q.taxMode === "inclusive" && <div className="small muted"><dt>Tax included in prices</dt><dd>{inr(q.tax)}</dd></div>}
      {q.taxMode === "off" && <p className="small muted">The marketplace has not set up tax calculation, so no tax is shown.</p>}
    </dl>
  );
}
