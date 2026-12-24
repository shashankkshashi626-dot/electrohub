import type { Metadata } from "next";
import Link from "next/link";
export const metadata: Metadata = { title: "Engineering tools", description: "Compare components, check compatibility and plan a computer whose parts fit together.", alternates: { canonical: "/tools" } };
export default function Page() {
  return (
    <div className="wrap page stack"><h1>Engineering tools</h1>
      <div className="tools four">
        <div><h2>PC builder</h2><p className="muted">Choose the parts for a computer and see at once whether they fit together, and what it costs.</p><Link className="btn blue" href="/tools/pc-builder">Build a computer</Link></div>
        <div><h2>Product comparison</h2><p className="muted">Put two to four parts in one table. Differences are highlighted and missing values are shown as unknown.</p><Link className="btn blue" href="/compare">Compare parts</Link></div>
        <div><h2>Compatibility checker</h2><p className="muted">Check supply voltage, logic level, shared buses and power for a pair of parts, with the reason for each result.</p><Link className="btn blue" href="/tools/compatibility">Check two parts</Link></div>
        <div><h2>Projects from our sellers</h2><p className="muted">See what our sellers have built and order one for yourself.</p><Link className="btn blue" href="/projects">Browse projects</Link></div>
      </div></div>
  );
}
