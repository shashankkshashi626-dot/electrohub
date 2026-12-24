import Link from "next/link";
import type { ReactNode } from "react";
import { cookies } from "next/headers";
import { LogOut, type LucideIcon } from "lucide-react";
import { logout } from "@/actions/account";
import { STATUS_LABEL } from "@/lib/order-state";
import { Collapse } from "./collapse";
import { Logo } from "./logo";
import { NavLink } from "./nav-link";
import { ThemeSwitch } from "./theme";
import { siteLink } from "@/lib/sites";

export type NavItem = [href: string, label: string, icon: LucideIcon, count?: number];
export type Site = "admin" | "seller";

/** A full-page site for staff or sellers: its own navigation, without the shop header and footer. */
export async function Workspace({ site, label, who, dashboard, groups, foot, children }: { site: Site; label: string; who: string; dashboard: NavItem; groups: [string, NavItem[]][]; foot: NavItem; children: ReactNode }) {
  const theme = (await cookies()).get("eh_theme")?.value ?? "light";
  const item = ([href, text, Icon, n]: NavItem, exact = false) => <NavLink key={href} href={href} exact={exact}><Icon size={18} aria-hidden /><span>{text}</span>{n ? <span className="count">{n}<span className="sr"> waiting</span></span> : null}</NavLink>;
  return (
    <div className={`workspace ${site}`}>
      <a className="skip" href="#main">Skip to main content</a>
      <div className="rail">
        <div className="rail-top"><Link href={dashboard[0]} className="logo"><Logo /></Link><Link href={siteLink("/")} className="rail-store">View store</Link></div>
        <Collapse as="nav" label={label} className="rail-nav">
          <p className="rail-site">{label}</p>
          {item(dashboard, true)}
          {groups.map(([title, items]) => <div key={title} className="rail-group"><p>{title}</p>{items.map((i) => item(i))}</div>)}
          <div className="rail-foot">
            {item(foot)}
            <form action={logout}><input type="hidden" name="next" value={`/${site}/login`} /><button><LogOut size={18} aria-hidden /><span>Log out</span></button></form>
            <p className="rail-user">{who}</p>
            <ThemeSwitch initial={theme} />
          </div>
        </Collapse>
      </div>
      <main id="main" tabIndex={-1} className="workspace-main"><div className="stack">{children}</div></main>
    </div>
  );
}

const STAGES = ["new", "accepted", "processing", "shipped", "delivered"];
/** Orders at each stage, drawn as a circuit trace. */
export function OrderStages({ base, counts, others }: { base: string; counts: { status: string; n: number }[]; others: string[] }) {
  const at = (s: string) => counts.find((x) => x.status === s)?.n ?? 0;
  return <><ol className="trace">{STAGES.map((s) => <li key={s} className={at(s) ? "live" : undefined}><Link href={`${base}?status=${s}`}><i aria-hidden /><b>{at(s)}</b><span>{STATUS_LABEL[s]}</span></Link></li>)}</ol>
    <ul className="trace-side">{others.map((s) => <li key={s}><Link href={`${base}?status=${s}`}>{STATUS_LABEL[s]}</Link> <b>{at(s)}</b></li>)}</ul></>;
}

/** What needs a decision. Entries with nothing waiting are left out. */
export function Queue({ items, empty }: { items: [n: number, one: string, many: string, href: string][]; empty: string }) {
  const waiting = items.filter(([n]) => n > 0);
  return <section className="panel"><h2>Waiting for you</h2>{waiting.length
    ? <ul className="queue">{waiting.map(([n, one, many, href]) => <li key={one}><Link href={href}><b>{n}</b><span>{n === 1 ? one : many}</span></Link></li>)}</ul>
    : <p className="muted">{empty}</p>}</section>;
}
