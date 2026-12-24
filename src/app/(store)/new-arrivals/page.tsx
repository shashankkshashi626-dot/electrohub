import type { Metadata } from "next";
import { Catalogue, type Params } from "@/components/catalogue";

export const metadata: Metadata = { title: "New arrivals", description: "The latest components added to the Ohmnest catalogue.", alternates: { canonical: "/new-arrivals" } };
export default async function Page({ searchParams }: { searchParams: Promise<Params> }) {
  return <div className="wrap page stack"><div><h1>New arrivals</h1><p className="lead" style={{ marginTop: 8 }}>Components in the order they joined the catalogue, newest first.</p></div><Catalogue base="/new-arrivals" params={await searchParams} defaultSort="newest" /></div>;
}
