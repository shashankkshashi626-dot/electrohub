import { SellerWorkspace } from "@/components/seller-workspace";

export const metadata = { title: { template: "%s | Ohmnest Seller", default: "Ohmnest Seller" }, robots: { index: false } };
export default function Layout({ children }: { children: React.ReactNode }) {
  return <SellerWorkspace>{children}</SellerWorkspace>;
}