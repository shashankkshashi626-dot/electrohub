import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { asActor } from "@/server/db";
import { productOptions } from "@/server/catalogue";
import { bomCost, projectDetail } from "@/server/projects";
import { currentActor, requireSeller } from "@/server/session";
import { sharedCopy } from "@/server/shared-projects";
import { submitShared, withdrawShared } from "@/actions/shared-projects";
import { addBomItem, deleteProject, removeBomItem, saveProject, updateBomItem } from "@/actions/projects";
import { ActionForm, Area, Check, Field, FileField, Hidden, Select, Submit } from "@/components/form";
import { Crumbs } from "@/components/ui";
import { inr, paiseToRupees } from "@/lib/format";
import { siteLink } from "@/lib/sites";

export const metadata = { title: "Project" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, { user, seller } = await requireSeller();
  if (!z.uuid().safeParse(id).success) notFound();
  const actor = await currentActor();
  const [d, options] = await Promise.all([asActor(actor, async (db) => ({ p: await projectDetail(db, id, user.id), shared: await sharedCopy(db, id, user.id) })), productOptions()]);
  const { p, shared } = d;
  if (!p) notFound();
  const cost = bomCost(p.items), groups = [...new Set(p.items.map((i) => i.group_name))];
  return (
    <>
      <Crumbs items={[["Projects", "/seller/projects"], [p.name]]} />
      <div className="between"><h1>{p.name}</h1>{p.items.length > 0 && <a className="btn plain no-print" href={`/seller/projects/${p.id}/export`} download>Export BOM as CSV</a>}</div>
      {p.notes && <p className="lead">{p.notes}</p>}
      <div className="checkout">
        <div className="stack">
          {!p.items.length && <div className="empty"><h2>No components yet</h2><p>Add the first component using the form on this page.</p></div>}
          {groups.map((g) => (
            <section className="panel" key={g}><h2>{g}</h2><ul className="list">{p.items.filter((i) => i.group_name === g).map((i) => (
              <li key={i.id} className="stack" style={{ gap: 8 }}>
                <div className="between"><div>{i.listed ? <Link href={siteLink(`/products/${i.slug}`)}>{i.name}</Link> : <span>{i.name} <span className="pill bad">No longer listed</span></span>}<p className="small muted">{i.manufacturer} {i.mpn}{i.designators && `, for ${i.designators}`}</p>{i.notes && <p className="small">{i.notes}</p>}</div>
                  <p className="num"><b>{i.quantity} pcs</b><br /><span className="small muted">{i.price !== null ? `${inr(i.price * i.quantity)} at ${inr(i.price)} each` : "No offer with enough stock"}</span></p></div>
                <details className="no-print"><summary className="small">Edit</summary>
                  <ActionForm action={updateBomItem} className="form"><Hidden projectId={p.id} itemId={i.id} /><div className="cols" style={{ marginTop: 10 }}><Field name="quantity" label="Quantity" type="number" min={1} defaultValue={i.quantity} /><Field name="group" label="Group" required={false} defaultValue={i.group_name} maxLength={60} /><Field name="designators" label="Reference designators" required={false} defaultValue={i.designators} placeholder="U1, U2" /><Field name="notes" label="Notes" required={false} defaultValue={i.notes} /></div><div><Submit small tone="blue">Save changes</Submit></div></ActionForm>
                  <ActionForm action={removeBomItem} className="inline"><Hidden projectId={p.id} itemId={i.id} /><Submit tone="link">Remove component</Submit></ActionForm></details>
              </li>))}</ul></section>))}
          {p.items.length > 0 && <section className="panel no-print" id="share"><h2>Sell this project</h2>
            <div className="stack" style={{ gap: 16 }}>
              {!shared && <p className="muted">Customers buy the whole project from the shop&apos;s Projects page, as one item at your price. We check each project first. Your notes, groups and reference designators stay private.</p>}
              {shared?.status === "pending" && <div className="notice warn"><p><b>Waiting for approval.</b> Customers cannot see or buy it yet. You will get a notification when it has been reviewed.</p></div>}
              {shared?.status === "approved" && <div className="notice good"><p><b>This project is on sale for {inr(shared.price!)}.</b> <Link href={siteLink(`/projects/shared/${shared.slug}`)}>View it on the Projects page</Link></p></div>}
              {shared?.offer_id && <p><Link href={`/seller/products/${shared.offer_id}`}>Change the price or stock</Link></p>}
              {(shared?.status === "rejected" || shared?.status === "removed") && <div className="notice bad"><p><b>{shared.status === "rejected" ? "This project needs changes before it can be sold." : "This project was taken down."}</b></p><p>{shared.review_note}</p></div>}
              <details open={!shared || shared.status === "rejected"}><summary>{shared ? "Change the details" : "Fill in the details"}</summary>
                <ActionForm action={submitShared}><Hidden projectId={p.id} />
                  <div style={{ marginTop: 14 }}><Field name="title" label="Title" maxLength={90} defaultValue={shared?.title ?? p.name} /></div>
                  <Field name="summary" label="Short summary" maxLength={180} defaultValue={shared?.summary} hint="One sentence that says what it does." />
                  <Area name="description" label="How it works" rows={8} defaultValue={shared?.description} hint="Explain what it does and what the buyer receives. Say if it comes assembled or as a kit." />
                  {!shared?.offer_id && <div className="cols"><Field name="price" label="Price (₹)" inputMode="decimal" defaultValue={shared?.price ? paiseToRupees(shared.price) : undefined} hint="For one complete project." /><Field name="stock" label="How many can you sell?" type="number" min={1} defaultValue={shared?.stock ?? 1} /></div>}
                  <Field name="makerName" label="Name to show" maxLength={60} defaultValue={shared?.maker_name ?? seller.name} hint="Everyone will see this name." />
                  <FileField name="photo" label={shared ? "Replace the photo" : "Photo of your project"} accept="image/jpeg,image/png,image/webp" required={!shared} hint="JPG, PNG or WebP. Large photos are made smaller for you." />
                  <Check name="own" label="This project and photo are mine to sell." />
                  {shared && <p className="hint">This sends your current parts list too. Customers cannot buy it until the changes are approved.</p>}
                  <div><Submit tone="blue">{shared ? "Send changes for approval" : "Send for approval"}</Submit></div></ActionForm></details>
              {shared && <ActionForm action={withdrawShared} className="inline" confirm="Stop selling this project? Its public page and photo are deleted. Your private project and past orders stay."><Hidden projectId={p.id} /><Submit tone="link">Stop selling</Submit></ActionForm>}
            </div></section>}
        </div>
        <div className="stack no-print">
          <div className="panel"><h2>Estimated cost</h2>{cost.priced ? <><p className="price">{inr(cost.total)}</p><p className="small muted">{cost.priced === cost.all ? "All components have an offer with enough stock." : `Covers ${cost.priced} of ${cost.all} components. The rest have no offer with enough stock.`} Delivery and tax are extra.</p></> : <p className="muted">An estimate appears when sellers offer these parts.</p>}</div>
          <div className="panel"><h2>Add a component</h2><ActionForm action={addBomItem} resetOnSuccess><Hidden projectId={p.id} /><Select name="productId" label="Component" options={options.map((o) => ({ value: o.id, label: `${o.mpn}, ${o.manufacturer}` }))} />
            <div className="cols"><Field name="quantity" label="Quantity" type="number" min={1} defaultValue={1} /><Field name="group" label="Group" required={false} maxLength={60} placeholder="Power" /></div><Field name="designators" label="Reference designators" required={false} placeholder="U1, U2" /><Field name="notes" label="Notes" required={false} /><Submit>Add component</Submit></ActionForm></div>
          <details className="panel"><summary><b>Project settings</b></summary><ActionForm action={saveProject}><Hidden projectId={p.id} /><div style={{ marginTop: 14 }}><Field name="name" label="Project name" defaultValue={p.name} /></div><Area name="notes" label="Notes" required={false} defaultValue={p.notes} /><Submit tone="blue">Save project</Submit></ActionForm>
            <div style={{ marginTop: 14 }}><ActionForm action={deleteProject} confirm="Delete this project and its bill of materials? If it is on sale, it also leaves the Projects page. This cannot be undone."><Hidden projectId={p.id} /><Submit tone="danger">Delete project</Submit></ActionForm></div></details>
        </div>
      </div>
    </>
  );
}
