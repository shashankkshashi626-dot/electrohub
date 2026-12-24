import type { Metadata } from "next";
import { Catalogue, type Params } from "@/components/catalogue";

export const metadata: Metadata = { title: "All products", description: "Browse electronic components by category, manufacturer, voltage, interface and package.", alternates: { canonical: "/products" } };
export default async function Page({ searchParams }: { searchParams: Promise<Params> }) {
  return <div className="wrap page stack"><h1>All products</h1><Catalogue base="/products" params={await searchParams} /></div>;
}
