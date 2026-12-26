import Link from "next/link";
import { Heart, MapPin, Menu as MenuIcon, Search, ShoppingCart, User } from "lucide-react";
import { asActor, sql } from "@/server/db";
import { cartCount } from "@/server/cart";
import { getCategories } from "@/server/catalogue";
import { currentActor, getSession } from "@/server/session";
import { getSettings } from "@/server/settings";
import { chooseAddress } from "@/actions/account";
import { ActionForm, Hidden } from "./form";
import { Logo } from "./logo";
import { Menu, NavLink } from "./nav-link";
import { MENU } from "@/lib/storefront";

export async function Header() {
  const [session, categories, settings, actor] = await Promise.all([getSession(), getCategories(), getSettings(), currentActor()]);
  const { cart, wishes, unread, places } = await asActor(actor, async (db) => ({
    cart: await cartCount(db, actor),
    wishes: session ? (await db.one<{ n: number }>(sql`SELECT count(*) AS n FROM wishlist_items i JOIN wishlists w ON w.id = i.wishlist_id WHERE w.user_id = ${session.user.id}`)).n : 0,
    unread: session ? (await db.one<{ n: number }>(sql`SELECT count(*) AS n FROM notifications WHERE user_id = ${session.user.id} AND read_at IS NULL`)).n : 0,
    places: session ? await db.many<{ id: string; label: string; line1: string; city: string; pin: string }>(sql`SELECT id, label, line1, city, pin FROM addresses WHERE user_id = ${session.user.id} ORDER BY is_default DESC, created_at`) : [],
  }));
  const to = places[0], links = MENU.filter(([href]) => !settings.hiddenLinks.includes(href));
  return (<>
    <header className="site-head">
      <a className="skip" href="#main">Skip to main content</a>
      <div className="announce"><div className="wrap">
        <p>{settings.announcement}</p>
        <nav aria-label="Business and help"><Link href="/become-a-supplier">Become a Supplier</Link><Link href="/contact?topic=order">Support</Link><Link href="/contact">Contact</Link></nav>
      </div></div>
      <div className="masthead"><div className="wrap">
        <Link href="/" className="logo"><Logo /></Link>
        <Menu className="deliver" summary={<><MapPin size={18} aria-hidden /><span>Deliver to</span><b>{to ? `${to.city} ${to.pin}` : "Add address"}</b></>}>
          <div className="pop">
            <p className="title">Delivery address</p>
            {to ? <>
              <ul className="places">{places.map((a) => <li key={a.id}><ActionForm action={chooseAddress} className="" quiet><Hidden id={a.id} />
                <button type="submit" aria-pressed={a === to}><b>{a.label}</b><span>{a.line1}, {a.city} {a.pin}</span></button></ActionForm></li>)}</ul>
              <p className="small muted">The one you choose is also selected at checkout.</p>
              <div className="row"><Link href="/account/addresses#form">Add a new address</Link><Link href="/account/addresses">Edit addresses</Link></div>
            </> : <>
              <p className="small muted">{session ? "Save the address where you want your orders delivered." : "Log in to save the address where you want your orders delivered."}</p>
              <Link className="btn small" href={session ? "/account/addresses#form" : "/login?next=/account/addresses"}>{session ? "Add address" : "Log in to add address"}</Link>
            </>}
          </div>
        </Menu>
        <form action="/search" className="search" role="search">
          <label className="sr" htmlFor="site-cat">Search within</label>
          <select id="site-cat" name="category" defaultValue=""><option value="">All Categories</option>{categories.map((c) => <option key={c.id} value={c.slug}>{c.name}</option>)}</select>
          <label className="sr" htmlFor="site-q">Search products</label>
          <input id="site-q" name="q" type="search" placeholder="Part number, product or specification" autoComplete="off" required />
          <button type="submit" aria-label="Search"><Search size={21} aria-hidden /></button>
        </form>
        <nav className="icons" aria-label="Your account">
          <Link href={session ? "/account" : "/login"}><User size={22} aria-hidden /><span>{session ? "Account" : "Log in"}</span>{unread > 0 && <span className="badge"><span className="sr">Unread notifications: </span>{unread}</span>}</Link>
          <Link href="/account/wishlist"><Heart size={22} aria-hidden /><span>Wishlist</span>{wishes > 0 && <span className="badge">{wishes}</span>}</Link>
          <Link href="/cart"><ShoppingCart size={22} aria-hidden /><span>Cart</span>{cart > 0 && <span className="badge">{cart > 99 ? "99+" : cart}</span>}</Link>
        </nav>
      </div></div>
      <div className="subnav"><div className="wrap">
        <Menu className="" summary={<><MenuIcon size={19} aria-hidden />Shop by Categories</>}>
          <div className="pop">
            {categories.map((c) => <Link key={c.id} href={`/categories/${c.slug}`}>{c.name}</Link>)}
            <div className="only-mobile"><hr />{links.map(([href, label]) => <Link key={href} href={href}>{label}</Link>)}</div>
          </div>
        </Menu>
        <nav className="links" aria-label="Main">{links.map(([href, label]) => <NavLink key={href} href={href} exact={href === "/"}>{label}</NavLink>)}</nav>
      </div></div>
    </header>
    {!settings.ordersOpen && <div className="paused" role="status"><p className="wrap">{settings.closedMessage}</p></div>}
  </>);
}
