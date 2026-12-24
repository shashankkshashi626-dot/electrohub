import Link from "next/link";

export const metadata = { title: "Page not found" };
export default function NotFound() {
  return <main id="main" className="wrap page"><div className="empty"><h1>Page not found</h1><p>The link may be old, or this account cannot open it.</p><Link className="btn" href="/seller">Go to the dashboard</Link></div></main>;
}
