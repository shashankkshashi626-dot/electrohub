import type { Metadata } from "next";
import { Catalogue, type Params } from "@/components/catalogue";

export const metadata: Metadata = { title: "Search results", robots: { index: false } };
export default async function Page({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  return <div className="wrap page stack"><h1>Search results</h1><Catalogue base="/search" params={params} /></div>;
}
