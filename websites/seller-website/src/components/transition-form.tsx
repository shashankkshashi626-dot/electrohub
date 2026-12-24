import type { FormState } from "@/server/action";
import type { SellerOrderStatus } from "@/lib/order-state";
import { ActionForm, Field, Hidden, Submit } from "./form";

const LABEL: Partial<Record<SellerOrderStatus, string>> = { accepted: "Accept order", processing: "Start processing", shipped: "Mark as shipped", delivered: "Mark as delivered", cancelled: "Cancel order", returned: "Accept return" };
export function TransitionForms({ id, from, to, action }: { id: string; from: SellerOrderStatus; to: SellerOrderStatus[]; action: (s: FormState, f: FormData) => Promise<FormState> }) {
  if (!to.length) return <p className="muted">Nothing to do for this order right now.</p>;
  return <div className="stack">{to.map((t) => {
    const back = from === "return_requested" && t === "delivered", why = t === "cancelled" || back;
    return (
      <ActionForm key={t} action={action} className="form"><Hidden id={id} to={t} />
        {t === "shipped" && <div className="cols"><Field name="carrier" label="Carrier" maxLength={80} /><Field name="tracking" label="Tracking number" maxLength={80} /><Field name="trackingUrl" label="Tracking page" type="url" required={false} placeholder="https://" /></div>}
        {why && <Field name="reason" label={back ? "Reason for declining the return" : "Reason for cancelling"} hint="The customer will see this." maxLength={500} />}
        <div><Submit tone={why ? "danger" : "primary"}>{back ? "Decline return" : LABEL[t] ?? t}</Submit></div></ActionForm>);
  })}</div>;
}
