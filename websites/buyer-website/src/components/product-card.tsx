import Link from "next/link";
import type { ProductCard as Card } from "@/server/catalogue";
import { addItem } from "@/actions/shop";
import { toggleCompare } from "@/actions/preferences";
import { ActionForm, Hidden, Submit } from "./form";
import { External } from "./ui";
import { Pic } from "./pic";
import { Price, Terms } from "./price";

const Specs = ({ rows }: { rows: Card["highlights"] }) => <dl>{rows.map((h) => <div key={h.label}><dt>{h.label}</dt><dd>{h.value}</dd></div>)}</dl>;

/** Offers are pointed out only where "offers" is set, which is the home page. Every other card shows just the price to pay.
 *  Full card on desktop. On phones and tablets the parts marked "wide" are hidden and the whole card links to the product. */
export function ProductCard({ p, comparing, offers }: { p: Card; comparing?: boolean; offers?: boolean }) {
  return (
    <article className="card">
      <Link href={`/products/${p.slug}`} className="pic" tabIndex={-1} aria-hidden="true"><Pic src={p.image} alt="" /></Link>
      <div className="body">
        <div>
          <p className="maker">{p.manufacturer}</p>
          <h3><Link href={`/products/${p.slug}`}>{p.name}</Link></h3>
          <p className="mpn wide">Model {p.mpn}</p>
        </div>
        <div className="specs wide">
          {p.highlights.length > 0 && <details><summary><span className="more">More specifications</span><span className="less">Fewer specifications</span><span className="sr"> for {p.name}</span></summary><Specs rows={p.highlights} /></details>}
        </div>
        <div className="buy">
          {p.best ? (
            <div>
              <Price price={p.best.price} was={offers ? p.best.was : null} from={p.offer_count > 1} />
              {offers && <Terms o={p.best} />}
              <p className="small muted wide">{p.offer_count > 1 ? `Lowest of ${p.offer_count} offers, from ${p.best.seller}` : `Sold by ${p.best.seller}`}</p>
              <p className={p.in_stock ? "stock wide" : "stock out"}>{p.in_stock ? "In stock" : "Out of stock"}</p>
            </div>
          ) : <p className="no-offer">No seller offers yet</p>}
          <div className="actions wide">
            {p.best && p.in_stock && <ActionForm action={addItem} className="add"><Hidden offerId={p.best.id} quantity="1" /><Submit small>Add to cart</Submit></ActionForm>}
            <Link className="btn plain small" href={`/products/${p.slug}`}>View product</Link>
          </div>
          <div className="extra small wide">
            {p.datasheet ? <External href={p.datasheet}>Datasheet</External> : <span />}
            <ActionForm action={toggleCompare} className="inline" quiet><Hidden productId={p.id} /><Submit tone="link">{comparing ? "Remove from compare" : "Compare"}</Submit></ActionForm>
          </div>
        </div>
      </div>
    </article>
  );
}
export const Grid = ({ items, comparing, offers }: { items: Card[]; comparing: string[]; offers?: boolean }) => <div className="grid">{items.map((p) => <ProductCard key={p.id} p={p} comparing={comparing.includes(p.id)} offers={offers} />)}</div>;
