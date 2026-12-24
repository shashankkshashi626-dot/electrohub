import Link from "next/link";
import { asPublic } from "@/server/db";
import { cardsByIds } from "@/server/catalogue";
import { clearCompare, readCompare } from "@/actions/preferences";

export async function CompareTray() {
  const ids = await readCompare();
  if (!ids.length) return null;
  const items = await asPublic((db) => cardsByIds(db, ids));
  if (!items.length) return null;
  return (
    <aside className="tray" aria-label="Products to compare"><div className="wrap">
      <p><b>Comparing {items.length} of 4:</b> {items.map((i) => i.mpn).join(", ")}</p>
      <div className="row">
        <form action={clearCompare}><button className="linkish">Clear</button></form>
        {items.length > 1 ? <Link className="btn blue small" href="/compare">Compare now</Link> : <span className="muted small">Add one more to compare</span>}
      </div>
    </div></aside>
  );
}
