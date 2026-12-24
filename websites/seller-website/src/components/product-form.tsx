import type { ReactNode } from "react";
import type { EditableProduct } from "@/server/products";
import type { FormState } from "@/server/action";
import { KINDS } from "@/lib/resources";
import { ActionForm, Area, Field, FileField, Hidden, type Option, Repeater, Select, Submit } from "./form";
import { Pic } from "./pic";

type Lists = { categories: Option[]; specs: Option[]; makers: string[] };
type Act = (s: FormState, f: FormData) => Promise<FormState>;
export function ProductForm({ action, lists, product, admin, removeImage, hidden = {}, children, submit }: { action: Act; lists: Lists; product?: EditableProduct; admin?: boolean; removeImage?: Act; hidden?: Record<string, string>; children?: ReactNode; submit: ReactNode }) {
  const p = product;
  return (
    <div className="stack">
      {p && p.images.length > 0 && <section className="panel"><h2>Current images</h2><ul className="row">{p.images.map((i) => <li key={i.id} style={{ width: 130 }} className="stack small"><Pic src={i.url} alt={i.alt} />{removeImage && <ActionForm action={removeImage} className="inline"><Hidden imageId={i.id} /><Submit tone="link">Remove</Submit></ActionForm>}</li>)}</ul></section>}
      <ActionForm action={action} className="stack">
        <Hidden {...hidden} />
        <section className="panel form"><h2>Product identity</h2><div className="cols">
          <Field name="name" label="Product name" defaultValue={p?.name} maxLength={160} /><Field name="mpn" label="Model number" defaultValue={p?.mpn} hint="The manufacturer's own part number." maxLength={80} />
          <Field name="manufacturer" label="Manufacturer" defaultValue={p?.manufacturer} list="makers" /><Select name="categoryId" label="Category" options={lists.categories} defaultValue={p?.category_id} /></div>
          <datalist id="makers">{lists.makers.map((m) => <option key={m} value={m} />)}</datalist>
          <Field name="shortDescription" label="Short description" defaultValue={p?.short_description} maxLength={240} /><Area name="description" label="Description" rows={7} defaultValue={p?.description} hint="Leave a blank line between paragraphs." />
          <div className="cols"><Field name="manufacturerUrl" label="Manufacturer product page" type="url" required={false} defaultValue={p?.manufacturer_url} placeholder="https://" /><Field name="keywords" label="Search keywords" required={false} defaultValue={p?.keywords} maxLength={300} /></div></section>
        <section className="panel form"><h2>Specifications</h2><p className="hint">Copy values from the manufacturer&apos;s datasheet. Leave out anything you cannot find. The minimum and maximum numbers make voltage filters and the compatibility checker work.</p>
          <Repeater initial={Math.max(3, p?.specs.length ?? 0)} addLabel="Add a specification" render={Array.from({ length: 24 }, (_, i) => { const s = p?.specs[i]; return (
            <div key={i}><div className="spec-row"><Select name={`spec_key.${i}`} label="Specification" options={lists.specs} defaultValue={s?.key} required={false} /><Field name={`spec_text.${i}`} label="Value" required={false} defaultValue={s?.text} placeholder="2.0 V to 5.5 V" /><Field name={`spec_min.${i}`} label="Minimum" required={false} inputMode="decimal" defaultValue={s?.min} /><Field name={`spec_max.${i}`} label="Maximum" required={false} inputMode="decimal" defaultValue={s?.max} /><Field name={`spec_url.${i}`} label="Source page" type="url" required={false} defaultValue={s?.url} placeholder="https://" /></div>
              {admin && <div style={{ maxWidth: 320, marginTop: 10 }}><Select name={`spec_type.${i}`} label="Source type" options={[{ value: "manufacturer", label: "Verified with the manufacturer" }, { value: "distributor", label: "Distributor listing" }, { value: "seller", label: "Provided by seller" }]} defaultValue={s?.type ?? "seller"} /></div>}</div>); })} /></section>
        <section className="panel form"><h2>Documents</h2><Repeater initial={Math.max(1, p?.docs.length ?? 0)} addLabel="Add a document" render={Array.from({ length: 6 }, (_, i) => { const d = p?.docs[i]; return <div className="cols" key={i}><Select name={`doc_kind.${i}`} label="Type" options={Object.entries(KINDS).map(([value, label]) => ({ value, label }))} defaultValue={d?.kind ?? "datasheet"} /><Field name={`doc_title.${i}`} label="Title" required={false} defaultValue={d?.title} /><Field name={`doc_url.${i}`} label="Link" type="url" required={false} defaultValue={d?.url} placeholder="https://" /></div>; })} /></section>
        <section className="panel form"><h2>Photos</h2><FileField name="images" label={p ? "Add photos" : "Product photos"} accept="image/jpeg,image/png,image/webp" multiple required={false} hint="JPG, PNG or WebP, up to 8 in total. Large photos are made smaller for you. Use photos you own or have permission to use. After an error, choose the files again." /></section>
        {children}
        <div className="row">{submit}</div>
      </ActionForm>
    </div>
  );
}
