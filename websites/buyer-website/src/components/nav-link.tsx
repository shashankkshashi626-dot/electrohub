"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { type ReactNode, useEffect, useRef } from "react";

export function NavLink({ href, exact, children }: { href: string; exact?: boolean; children: ReactNode }) {
  const path = usePathname(), on = exact ? path === href : path === href || path.startsWith(`${href}/`);
  return <Link href={href} aria-current={on ? "page" : undefined}>{children}</Link>;
}
/** A <details> menu that closes on Escape, on outside clicks and after navigation. */
export function Menu({ className, summary, children }: { className: string; summary: ReactNode; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null), path = usePathname();
  useEffect(() => { if (ref.current) ref.current.open = false; }, [path]);
  useEffect(() => {
    const el = ref.current!;
    const click = (e: MouseEvent) => { const t = e.target as Element; if (el.open && (!el.contains(t) || t.closest("a"))) el.open = false; };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape" && el.open) { el.open = false; el.querySelector("summary")?.focus(); } };
    document.addEventListener("click", click);
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("click", click); document.removeEventListener("keydown", key); };
  }, []);
  return <details ref={ref} className={`menu ${className}`}><summary>{summary}</summary>{children}</details>;
}
