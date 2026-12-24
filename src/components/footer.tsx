import Link from "next/link";
import { cookies } from "next/headers";
import { getSettings } from "@/server/settings";
import { Logo } from "./logo";
import { ThemeSwitch } from "./theme";
import { siteLink } from "@/lib/sites";

const COLS: [string, [string, string][]][] = [
  ["Shop", [["All products", "/products"], ["Categories", "/categories"], ["New arrivals", "/new-arrivals"], ["Best sellers", "/best-sellers"]]],
  ["Engineering", [["Compare parts", "/compare"], ["Compatibility checker", "/tools/compatibility"], ["PC builder", "/tools/pc-builder"], ["Projects", "/projects"], ["Technical resources", "/resources"]]],
  ["Company", [["About Ohmnest", "/about"], ["Contact", "/contact"], ["Become a supplier", "/become-a-supplier"], ["Seller login", "/seller/login"]]],
  ["Policies", [["Privacy", "/privacy"], ["Terms", "/terms"], ["Shipping", "/shipping-policy"], ["Returns and refunds", "/return-policy"]]],
];
export async function Footer() {
  const [settings, jar] = await Promise.all([getSettings(), cookies()]);
  return (
    <footer className="site">
      <div className="wrap cols4">
        <div>
          <Link href="/" className="logo"><Logo /></Link>
          <p style={{ marginTop: 10, maxWidth: "36ch" }}>Engineering components for students, makers and professionals.</p>
          {settings.supportEmail && <p><a href={`mailto:${settings.supportEmail}`}>{settings.supportEmail}</a></p>}
          {settings.supportPhone && <p>{settings.supportPhone}</p>}
          {settings.businessAddress && <p>{settings.businessAddress}</p>}
        </div>
        {COLS.map(([title, links]) => <nav key={title} aria-label={title}><h2>{title}</h2><ul>{links.map(([label, href]) => <li key={href}><Link href={siteLink(href)}>{label}</Link></li>)}</ul></nav>)}
      </div>
      <div className="wrap base">
        <p>Product and manufacturer names belong to their owners.</p>
        <ThemeSwitch initial={jar.get("eh_theme")?.value ?? "light"} />
      </div>
    </footer>
  );
}
