import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { getCategories } from "@/server/catalogue";
import { count } from "@/lib/format";

export const metadata: Metadata = { title: "Categories", description: "Development boards, sensors, communication modules, ICs, processors, robotics, power and test equipment.", alternates: { canonical: "/categories" } };
export default async function Page() {
  return (
    <div className="wrap page stack"><h1>Categories</h1>
      <div className="cats">{(await getCategories()).map((c) => (
        <Link className="cat" key={c.id} href={`/categories/${c.slug}`}><div><h2 style={{ fontSize: "1.08rem" }}>{c.name}</h2><p>{c.description}</p><p className="count">{count(c.products, "product")}</p></div>{c.image && <Image src={c.image} alt="" width={600} height={400} sizes="(max-width: 960px) 50vw, 340px" />}</Link>))}</div>
    </div>
  );
}
