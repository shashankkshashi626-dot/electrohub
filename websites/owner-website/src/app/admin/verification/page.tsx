import { requireAdmin } from "@/server/session";
import { SellerList } from "@/components/seller-list";
export const metadata = { title: "Seller verification" };
export default async function Page() { await requireAdmin(); return <><div><h1>Seller verification</h1><p className="muted" style={{ marginTop: 6 }}>Open an application to read its documents and decide.</p></div><SellerList status="pending" empty="No applications are waiting." /></>; }
