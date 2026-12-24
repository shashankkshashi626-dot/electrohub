import type { Metadata } from "next";
import Link from "next/link";
import { asActor } from "@/server/db";
import { quoteCart } from "@/server/orders";
import { currentActor } from "@/server/session";
import { removeItem, updateItem } from "@/actions/shop";
import { ActionForm, Field, Hidden, Submit } from "@/components/form";
import { Pic } from "@/components/pic";
import { Empty } from "@/components/ui";
import { inr } from "@/lib/format";
import { Totals } from "@/components/totals";

export const metadata: Metadata = { title: "Shopping cart", robots: { index: false } };
export default async function Page() {
  const actor = await currentActor(), q = await asActor(actor, (db) => quoteCart(db, actor));
  if (!q.groups.length) return <div className="wrap page stack"><h1>Shopping cart</h1><Empty title="Your cart is empty"><p>Products with a live seller offer show an Add to cart button.</p><Link className="btn" href="/products">Find products</Link></Empty></div>;
  return (
    <div className="wrap page stack"><h1>Shopping cart</h1>
      <div className="checkout"><div className="stack">
        {q.problems.map((p) => <p key={p} className="notice warn" role="alert">{p}</p>)}
        {q.groups.map((g) => <section className="panel" key={g.sellerId}><h2>Sold by {g.seller}</h2>{g.lines.map((l) => (
          <div className="line" key={l.offer_id}><div className="thumb"><Pic src={l.image} alt="" /></div>
            <div><Link href={`/products/${l.slug}`}>{l.name}</Link><p className="small muted">{l.mpn}, {inr(l.price)} each{l.usual > l.price && <> <s>{inr(l.usual)}</s></>}</p>{l.bulk_min && l.bulk_price && l.quantity < l.bulk_min && <p className="bulk small">Buy {l.bulk_min.toLocaleString("en-IN")} or more for {inr(l.bulk_price)} each</p>}</div><p className="amount"><b>{inr(l.price * l.quantity)}</b></p>
            <div className="controls"><ActionForm action={updateItem} className="inline"><Hidden offerId={l.offer_id} /><div className="qty"><Field name="quantity" label="Quantity" type="number" min={1} max={Math.max(l.available, 1)} defaultValue={l.quantity} key={l.quantity} /></div><Submit small tone="plain">Update</Submit></ActionForm>
              <ActionForm action={removeItem} className="inline" quiet><Hidden offerId={l.offer_id} /><Submit tone="link">Remove</Submit></ActionForm></div></div>))}
        </section>)}</div>
        <aside className="panel summary"><h2>Order summary</h2><Totals q={q} estimate />{q.problems.length ? <p className="hint" style={{ marginTop: 16 }}>{q.open ? "Fix the items marked above to continue." : "You can order when the shop opens again. Your cart is kept."}</p> : <Link className="btn" style={{ width: "100%", marginTop: 16 }} href="/checkout">Continue to checkout</Link>}</aside>
      </div></div>
  );
}
