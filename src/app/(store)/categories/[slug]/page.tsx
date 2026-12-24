import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getCategories } from "@/server/catalogue";
import { Catalogue, type Params } from "@/components/catalogue";
import { Crumbs } from "@/components/ui";

type P = { params: Promise<{ slug: string }>; searchParams: Promise<Params> };
const find = async (slug: string) => (await getCategories()).find((c) => c.slug === slug);
export async function generateMetadata({ params }: P): Promise<Metadata> {
  const c = await find((await params).slug);
  return c ? { title: c.name, description: c.description, alternates: { canonical: `/categories/${c.slug}` } } : {};
}
export default async function Page({ params, searchParams }: P) {
  const c = await find((await params).slug);
  if (!c) notFound();
  return (
    <div className="wrap page stack">
      <div><Crumbs items={[["Home", "/"], ["Categories", "/categories"], [c.name]]} /><h1>{c.name}</h1><p className="lead" style={{ marginTop: 8 }}>{c.description}</p></div>
      <Catalogue base={`/categories/${c.slug}`} category={c.slug} params={await searchParams} />
    </div>
  );
}
