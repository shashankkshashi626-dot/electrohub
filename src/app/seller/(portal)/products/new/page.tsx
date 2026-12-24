import Link from "next/link";
import { asActor } from "@/server/db";
import { productOptions } from "@/server/catalogue";
import { formLists } from "@/server/products";
import { currentActor, requireSeller } from "@/server/session";
import { addExisting, addNew } from "@/actions/seller";
import { ActionForm, Select, Submit } from "@/components/form";
import { OfferFields } from "@/components/offer-fields";
import { ProductForm } from "@/components/product-form";
import { Crumbs, Tabs } from "@/components/ui";

export const metadata = { title: "Add a product" };
export default async function Page({ searchParams }: { searchParams: Promise<{ mode?: string }> }) {
  await requireSeller();
  const { mode = "" } = await searchParams, buttons = <><Submit>Submit for approval</Submit><Submit tone="plain" name="intent" value="draft">Save as draft</Submit></>;
  return <><Crumbs items={[["Products", "/seller/products"], ["Add a product"]]} /><h1>Add a product</h1><Tabs base="/seller/products/new" param="mode" current={mode} items={[["", "Already in the catalogue"], ["new", "New to the catalogue"]]} />
    {mode === "new" ? <><p className="muted">First check that the part is not already listed. New parts are reviewed before they join the shared catalogue.</p><ProductForm action={addNew} lists={await asActor(await currentActor(), formLists)} submit={buttons}><section className="panel form"><h2>Your offer</h2><OfferFields /></section></ProductForm></>
      : <section className="panel"><ActionForm action={addExisting}><Select name="productId" label="Product" options={(await productOptions()).map((p) => ({ value: p.id, label: `${p.mpn}, ${p.name}` }))} hint={<>Not in the list? <Link href="/seller/products/new?mode=new">Add a new product</Link>.</>} /><OfferFields /><div className="row">{buttons}</div></ActionForm></section>}</>;
}
