import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import StoreLayout from "@/app/(store)/layout";
import { logout } from "@/actions/account";
import { separateSites, siteUrl } from "@/lib/sites";
import { getSession } from "@/server/session";
import { Logo } from "@/components/logo";
import { SellerWorkspace } from "@/components/seller-workspace";

export const metadata = { robots: { index: false } };
/** Applicants are still shop customers. Approved sellers stay inside their own site. */
export default async function Layout({ children }: { children: React.ReactNode }) {
  const [s, h] = await Promise.all([getSession(), headers()]), shop = h.get("x-site") === "shop", approved = s?.seller?.status === "approved";
  if (approved && shop && separateSites()) redirect(`${siteUrl("seller")}/seller/verification`);
  if (approved) return <SellerWorkspace>{children}</SellerWorkspace>;
  if (shop || !separateSites()) return <StoreLayout>{children}</StoreLayout>;
  return <div className="solo seller"><div className="solo-bar"><Link href="/seller/verification" className="logo"><Logo /></Link><form action={logout}><input type="hidden" name="next" value="/seller/login" /><button>Log out</button></form></div><main id="main" tabIndex={-1}>{children}</main></div>;
}
