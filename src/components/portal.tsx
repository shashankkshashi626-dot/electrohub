import type { ReactNode } from "react";
import { logout } from "@/actions/account";
import { Collapse } from "./collapse";
import { CompareTray } from "./compare-tray";
import { Footer } from "./footer";
import { Header } from "./header";
import { NavLink } from "./nav-link";

export function Portal({ label, links, children }: { label: string; links: [string, string, ReactNode?][]; children: ReactNode }) {
  return <><Header /><main id="main" tabIndex={-1} className="wrap page"><div className="portal">
    <Collapse as="nav" label={label} className="side">{links.map(([href, text, badge], i) => <NavLink key={href} href={href} exact={i === 0}>{text}{badge ? <span className="pill warn">{badge}</span> : null}</NavLink>)}<div className="sep" /><form action={logout}><button>Log out</button></form></Collapse>
    <div className="stack">{children}</div></div></main><CompareTray /><Footer /></>;
}
