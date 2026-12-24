import Link from "next/link";
import { notFound } from "next/navigation";
import { adminDb } from "@/server/admin-db";
import { editableProduct, formLists } from "@/server/products";
import { adminRemoveImage, adminSaveProduct, productDecision } from "@/actions/admin";
import { ActionForm, Area, Hidden, Submit } from "@/components/form";
import { ProductForm } from "@/components/product-form";
import { Crumbs, Pill } from "@/components/ui";
import { siteLink } from "@/lib/sites";

export const metadata = { title: "Edit product" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, d = await adminDb(async (db) => ({ p: await editableProduct(db, id), lists: await formLists(db) }));
  if (!d.p) notFound();
  const p = d.p;
  return <><Crumbs items={[["Products", "/admin/products"], [p.mpn]]} /><div className="between"><h1>{p.name}</h1><Pill status={p.status} /></div>{p.status === "approved" && <p><Link href={siteLink(`/products/${p.slug}`)}>View product page</Link></p>}{p.review_note && <p className="notice warn"><b>Review note:</b> {p.review_note}</p>}
    <section className="panel stack"><h2>Review</h2>{p.status === "pending" && <p className="muted">Compare each value with its source page before you approve. Values stay labelled as provided by the seller until you change their source type.</p>}
      {p.status !== "approved" && <ActionForm action={productDecision} className="inline"><Hidden id={p.id} to="approved" /><Submit>{p.status === "pending" ? "Approve product" : "Publish product"}</Submit></ActionForm>}
      {p.status === "pending" && <ActionForm action={productDecision}><Hidden id={p.id} to="rejected" /><Area name="note" label="Reason for rejecting" rows={2} hint="The seller will see this." /><div><Submit tone="danger">Reject product</Submit></div></ActionForm>}
      {p.status === "approved" && <details><summary>Remove this product</summary><ActionForm action={productDecision}><Hidden id={p.id} to="removed" /><Area name="note" label="Reason" rows={2} hint="For example: prohibited item or wrong specifications. Every offer for it is hidden." /><div><Submit tone="danger">Remove product</Submit></div></ActionForm></details>}</section>
    <ProductForm admin action={adminSaveProduct} lists={d.lists} product={p} removeImage={adminRemoveImage} hidden={{ productId: p.id }} submit={<Submit>Save product</Submit>} /></>;
}
