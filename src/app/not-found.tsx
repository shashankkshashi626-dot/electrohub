import Link from "next/link";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { headers } from "next/headers";
export const metadata = { title: "Page not found" };
export default async function NotFound() {
  const site = (await headers()).get("x-site");
  if (site === "admin" || site === "seller") return <main id="main" className="wrap page"><div className="empty"><h1>Page not found</h1><p>The link may be old, or this account cannot open it.</p><Link className="btn" href={`/${site}`}>Go to the dashboard</Link></div></main>;
  return <><Header /><main id="main" className="wrap page"><div className="empty"><h1>Page not found</h1><p>The link may be old, or the product may no longer be listed.</p><div className="row"><Link className="btn" href="/products">See all products</Link><Link className="btn plain" href="/">Go to the homepage</Link></div></div></main><Footer /></>;
}
