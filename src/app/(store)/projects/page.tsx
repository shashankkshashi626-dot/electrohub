import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { asPublic } from "@/server/db";
import { approvedProjects } from "@/server/shared-projects";
import { inr } from "@/lib/format";
import { Empty } from "@/components/ui";

export const metadata: Metadata = { title: "Projects", description: "Finished electronics projects made by our sellers, ready to order.", alternates: { canonical: "/projects" } };
export default async function Page() {
  const items = await asPublic(approvedProjects);
  return (
    <div className="wrap page stack">
      <div><h1>Projects</h1><p className="lead" style={{ marginTop: 8 }}>Made by our sellers and sold as one item. Open one to see how it works and order it.</p></div>
      {items.length ? <ul className="builds">{items.map((s) => (
        <li key={s.id}><article className="build">
          <div className="pic"><Image src={`/media/${s.image_key}`} alt="" width={720} height={480} sizes="(max-width: 680px) 100vw, (max-width: 1240px) 50vw, 450px" /></div>
          <h2><Link href={`/projects/shared/${s.slug}`}>{s.title}</Link></h2>
          <p>{s.summary}</p>
          {s.price === null ? <p className="price"><span className="small muted">Not available right now</span></p> : <p className="price">{inr(s.price)}</p>}
          <p className="small muted">By {s.maker_name}{s.price !== null && s.available < 1 && ". Out of stock"}</p>
        </article></li>))}</ul>
        : <Empty title="No projects yet"><p>Finished projects from our sellers appear here, ready to order.</p><Link className="btn blue" href="/products">Browse products</Link></Empty>}
    </div>
  );
}
