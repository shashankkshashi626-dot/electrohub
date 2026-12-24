export const SELLER_ORDER_STATUSES = [
  "awaiting_payment", "new", "accepted", "processing", "shipped", "delivered", "cancelled", "return_requested", "returned",
] as const;
export type SellerOrderStatus = (typeof SELLER_ORDER_STATUSES)[number];
export type OrderActor = "customer" | "seller" | "admin";

const bySeller: Partial<Record<SellerOrderStatus, SellerOrderStatus[]>> = {
  new: ["accepted", "cancelled"],
  accepted: ["processing", "cancelled"],
  processing: ["shipped", "cancelled"],
  shipped: ["delivered"],
  return_requested: ["returned", "delivered"],
};
const byCustomer: Partial<Record<SellerOrderStatus, SellerOrderStatus[]>> = {
  awaiting_payment: ["cancelled"],
  new: ["cancelled"],
  accepted: ["cancelled"],
  delivered: ["return_requested"],
};

export function allowedTransitions(from: SellerOrderStatus, actor: OrderActor): SellerOrderStatus[] {
  if (actor === "seller") return bySeller[from] ?? [];
  if (actor === "customer") return byCustomer[from] ?? [];
  return [...new Set([...(bySeller[from] ?? []), ...(from === "awaiting_payment" ? ["cancelled" as const] : [])])];
}
export const canTransition = (from: SellerOrderStatus, to: SellerOrderStatus, actor: OrderActor) =>
  allowedTransitions(from, actor).includes(to);

export const STATUS_LABEL: Record<string, string> = {
  awaiting_payment: "Awaiting payment", pending_payment: "Awaiting payment", placed: "Placed", new: "New", accepted: "Accepted",
  processing: "Processing", shipped: "Shipped", delivered: "Delivered", cancelled: "Cancelled",
  return_requested: "Return requested", returned: "Returned",
  draft: "Draft", pending: "Pending approval", approved: "Approved", active: "Active", paused: "Paused", rejected: "Rejected",
  removed: "Removed", suspended: "Suspended", created: "Not paid", captured: "Paid", failed: "Failed",
  requested: "Requested", processed: "Processed", disabled: "Disabled",
};
export const STATUS_TONE: Record<string, "good" | "warn" | "bad" | "info"> = {
  delivered: "good", approved: "good", active: "good", captured: "good", processed: "good",
  cancelled: "bad", rejected: "bad", removed: "bad", suspended: "bad", failed: "bad", disabled: "bad",
  pending: "warn", awaiting_payment: "warn", pending_payment: "warn", return_requested: "warn", requested: "warn", paused: "warn", created: "warn",
};
