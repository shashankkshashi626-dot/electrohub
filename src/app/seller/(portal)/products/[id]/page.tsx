import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { asActor, sql } from "@/server/db";
import { editableProduct, formLists } from "@/server/products";
import { currentActor, requireSeller } from "@/server/session";
import { changeListing, editOffer, editProduct, removeImage } from "@/actions/seller";
import { ActionForm, Hidden, Submit } from "@/components/form";
import { OfferFields } from "@/components/offer-fields";
import { ProductForm } from "@/components/product-form";
import { Crumbs, Pill } from "@/components/ui";
import { siteLink } from "@/lib/sites";

export const metadata = { title: "Edit listing" };
type O = { id: string; product_id: string; status: string; review_note: string | null; sku: string | null; price_paise: number; quantity: number; reserved: number; low_stock_threshold: number; seller_note: string };
export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string }> }) {
  const { id } = await params, s = await requireSeller();
  if (!z.uuid().safeParse(id).success) notFound();
  const d = await asActor(await currentActor(), async (db) => { const o = await db.maybe<O>(sql`SELECT sp.*, i.quantity, i.reserved, i.low_stock_threshold FROM seller_products sp JOIN inventory i ON i.seller_product_id = sp.id WHERE sp.id = ${id} AND sp.seller_id = ${s.seller.id}`); return o && { o, p: (await editableProduct(db, o.product_id))!, lists: await formLists(db) }; });
  if (!d) notFound();
  const { o, p } = d, mine = p.created_by_seller === s.seller.id && ["draft", "pending", "rejected"].includes(p.status), note = o.review_note ?? (mine ? p.review_note : null);
  const go = (to: string, label: string) => <ActionForm action={changeListing} className="inline"><Hidden offerId={o.id} to={to} /><Submit small tone="plain">{label}</Submit></ActionForm>;
  return <><Crumbs items={[["Products", "/seller/products"], [p.mpn]]} /><div className="between"><h1>{p.name}</h1><Pill status={o.status} /></div>
    {(await searchParams).saved && <p className="notice good" role="status">{o.status === "pending" ? "Sent for approval. You will get a notification when it is reviewed." : "Draft saved."}</p>}
    {note && ["rejected"].includes(o.status === "rejected" ? "rejected" : p.status) && <p className="notice warn"><b>Reviewer note:</b> {note}</p>}
    <div className="row">{o.status === "active" && go("paused", "Pause listing")}{o.status === "paused" && go("active", "Resume listing")}{o.status === "pending" && go("paused", "Withdraw from review")}{["draft", "rejected"].includes(o.status) && go("pending", "Submit for approval")}{p.status === "approved" && <Link href={siteLink(p.kind === "project" ? `/projects/shared/${p.slug}` : `/products/${p.slug}`)}>{p.kind === "project" ? "View project page" : "View product page"}</Link>}</div>
    <section className="panel"><h2>Your offer</h2>{o.reserved > 0 && <p className="hint" style={{ marginBottom: 12 }}>{o.reserved} units are reserved for open orders.</p>}<ActionForm action={editOffer}><Hidden offerId={o.id} /><OfferFields o={o} /><div><Submit>Save offer</Submit></div></ActionForm></section>
    {mine ? <><h2>Product details</h2><ProductForm action={editProduct} lists={d.lists} product={p} removeImage={removeImage} hidden={{ productId: p.id }} submit={<><Submit>Save and submit for approval</Submit><Submit tone="plain" name="intent" value="draft">Save as draft</Submit></>} /></>
      : p.kind === "project" ? <section className="panel"><h2>Project details</h2><p>Change the title, photo and description from <Link href="/seller/projects">your projects</Link>.{p.status !== "approved" && " Customers cannot buy it until it is approved."}</p></section>
      : <section className="panel"><h2>Product details</h2><p>This part is in the shared catalogue, so its name and specifications are the same for every seller. Found a mistake? <Link href={siteLink("/contact")}>Tell us</Link> and include the datasheet page.</p></section>}</>;
}
