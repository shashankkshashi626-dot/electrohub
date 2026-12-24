import Link from "next/link";
import type { ReactNode } from "react";
import { STATUS_LABEL, STATUS_TONE } from "@/lib/order-state";

export const Pill = ({ status }: { status: string }) => <span className={`pill ${STATUS_TONE[status] ?? ""}`}>{STATUS_LABEL[status] ?? status}</span>;
export const Empty = ({ title, children }: { title: string; children?: ReactNode }) => <div className="empty"><h2>{title}</h2>{children}</div>;
export function Crumbs({ items }: { items: [string, string?][] }) {
  return <nav aria-label="Breadcrumb"><ol className="crumbs">{items.map(([label, href]) => <li key={label}>{href ? <Link href={href}>{label}</Link> : <span aria-current="page">{label}</span>}</li>)}</ol></nav>;
}
export function Table({ head, rows, empty, caption, foot }: { head: (string | [string, "num"])[]; rows: { key: string; cells: ReactNode[] }[]; empty: ReactNode; caption: string; foot?: ReactNode }) {
  if (!rows.length) return <div className="empty"><p>{empty}</p></div>;
  const num = head.map((h) => Array.isArray(h));
  return (
    <div className="scroll" tabIndex={0} role="region" aria-label={caption}>
      <table>
        <caption className="sr">{caption}</caption>
        <thead><tr>{head.map((h, i) => <th key={i} scope="col" className={num[i] ? "num" : undefined}>{Array.isArray(h) ? h[0] : h}</th>)}</tr></thead>
        <tbody>{rows.map((r) => <tr key={r.key}>{r.cells.map((c, i) => <td key={i} className={num[i] ? "num" : undefined}>{c}</td>)}</tr>)}</tbody>
        {foot}
      </table>
    </div>
  );
}
export function Stats({ items }: { items: { label: string; value: ReactNode; href?: string }[] }) {
  return <div className="stats">{items.map((s) => { const inner = <><span>{s.label}</span><b>{s.value}</b></>; return s.href ? <Link key={s.label} href={s.href}>{inner}</Link> : <div key={s.label}>{inner}</div>; })}</div>;
}
export const Tabs = ({ items, current, base, param = "status" }: { items: [string, string][]; current: string; base: string; param?: string }) => (
  <nav className="tabs" aria-label="Filter">{items.map(([v, label]) => <Link key={v} href={v ? `${base}?${param}=${v}` : base} aria-current={v === current ? "page" : undefined}>{label}</Link>)}</nav>
);
export const External = ({ href, children }: { href: string; children: ReactNode }) => <a href={href} target="_blank" rel="noopener noreferrer">{children}<span className="sr"> (opens in a new tab)</span></a>;

/** Renders the small text format used by policy pages: ## headings, - lists and paragraphs. No HTML is accepted. */
export function RichText({ text }: { text: string }) {
  return (
    <div className="prose">
      {text.replace(/\r/g, "").split(/\n{2,}/).flatMap((block, i) => {
        const [first, ...rest] = block.split("\n");
        const out: ReactNode[] = [];
        let lines = [first, ...rest];
        if (first.startsWith("## ")) { out.push(<h2 key={`${i}h`}>{first.slice(3)}</h2>); lines = rest; }
        if (!lines.length) return out;
        if (lines.every((l) => l.startsWith("- "))) out.push(<ul key={i}>{lines.map((l, j) => <li key={j}>{l.slice(2)}</li>)}</ul>);
        else out.push(<p key={i}>{lines.join(" ")}</p>);
        return out;
      })}
    </div>
  );
}
