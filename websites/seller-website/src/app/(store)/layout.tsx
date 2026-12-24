import { Header } from "@/components/header";
import { Footer } from "@/components/footer";
import { CompareTray } from "@/components/compare-tray";

export default function StoreLayout({ children }: { children: React.ReactNode }) {
  return <><Header /><main id="main" tabIndex={-1}>{children}</main><CompareTray /><Footer /></>;
}
