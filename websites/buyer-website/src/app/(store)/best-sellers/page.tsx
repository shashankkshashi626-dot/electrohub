import type { Metadata } from "next";
import { readCompare } from "@/actions/preferences";
import Link from "next/link";
import { asPublic } from "@/server/db";
import { bestSellers } from "@/server/catalogue";
import { Grid } from "@/components/product-card";
import { Empty } from "@/components/ui";

export const metadata: Metadata = { title: "Best sellers", description: "Components ranked by units ordered on Ohmnest.", alternates: { canonical: "/best-sellers" } };
export default async function Page() {
  const [items, comparing] = await Promise.all([asPublic((db) => bestSellers(db, 24)), readCompare()]);
  return (
    <div className="wrap page stack"><div><h1>Best sellers</h1><p className="lead" style={{ marginTop: 8 }}>Ranked by units ordered on Ohmnest, excluding cancelled and returned orders.</p></div>
      {items.length ? <Grid items={items} comparing={comparing} /> : <Empty title="No sales to rank yet"><p>This list fills in from real orders. Until then, browse the full catalogue.</p><Link className="btn" href="/products">See all products</Link></Empty>}
    </div>
  );
}
