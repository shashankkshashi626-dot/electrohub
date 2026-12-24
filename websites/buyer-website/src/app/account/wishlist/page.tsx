import Link from "next/link";
import { asActor, sql } from "@/server/db";
import { cardsByIds } from "@/server/catalogue";
import { currentActor, requireUser } from "@/server/session";
import { moveToCart, toggleWish } from "@/actions/shop";
import { ActionForm, Hidden, Submit } from "@/components/form";
import { Pic } from "@/components/pic";
import { Empty } from "@/components/ui";
import { inr } from "@/lib/format";

export const metadata = { title: "My wishlist" };
export default async function Page() {
  const { user } = await requireUser();
  const items = await asActor(await currentActor(), async (db) => cardsByIds(db, (await db.many<{ id: string }>(sql`SELECT i.product_id AS id FROM wishlist_items i JOIN wishlists w ON w.id = i.wishlist_id WHERE w.user_id = ${user.id} ORDER BY i.added_at DESC`)).map((r) => r.id)));
  return <><div><h1>My wishlist</h1><p className="muted" style={{ marginTop: 6 }}>We notify you in your account when a seller lowers a price here or restocks an item.</p></div>{!items.length ? <Empty title="Nothing saved yet"><p>Select Save to wishlist on a product page to keep it here.</p><Link className="btn" href="/products">Find products</Link></Empty> : <div className="panel">{items.map((p) => (
    <div className="line" key={p.id}><div className="thumb"><Pic src={p.image} alt="" /></div><div><Link href={`/products/${p.slug}`}>{p.name}</Link><p className="small muted">{p.manufacturer} {p.mpn}</p></div><p className="amount"><b>{p.best ? inr(p.best.price) : ""}</b></p>
      <div className="controls">{p.best && p.in_stock ? <ActionForm action={moveToCart} className="inline"><Hidden productId={p.id} offerId={p.best.id} /><Submit small>Move to cart</Submit></ActionForm> : <span className="muted small">{p.best ? "Out of stock" : "No seller offers yet"}</span>}<ActionForm action={toggleWish} className="inline" quiet><Hidden productId={p.id} /><Submit tone="link">Remove</Submit></ActionForm></div></div>))}</div>}</>;
}
