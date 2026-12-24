import type { Saving } from "@/server/catalogue";
import { date, inr } from "@/lib/format";

/** The price, with the earlier price crossed out while an offer runs. */
export function Price({ price, was, from }: { price: number; was: number | null; from?: boolean }) {
  const off = was ? Math.floor(((was - price) / was) * 100) : 0;
  return (
    <p className="price">{from && <span className="small from">From </span>}{inr(price)}
      {was && <>{" "}<span className="cut"><span className="was"><span className="sr">Before this offer: </span><s>{inr(was)}</s></span>{off > 0 && <>{" "}<span className="off">{off}% off</span></>}</span></>}
    </p>
  );
}
/** The offer's end date and the price for larger quantities, when there are any. */
export function Terms({ o }: { o: Saving }) {
  return <>
    {o.ends && <p className="small wide">Offer ends {date(o.ends)}</p>}
    {o.bulk_min && o.bulk_price && <p className="bulk small"><b>{inr(o.bulk_price)} each</b> when you buy {o.bulk_min.toLocaleString("en-IN")} or more</p>}
  </>;
}
