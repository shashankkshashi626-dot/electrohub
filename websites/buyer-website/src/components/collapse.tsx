"use client";
import { type ReactNode, useId, useState } from "react";

/** Always open on wide screens; a toggle on narrow ones. */
export function Collapse({ label, className, children, as: As = "div" }: { label: string; className: string; children: ReactNode; as?: "div" | "nav" }) {
  const [open, setOpen] = useState(false), id = useId();
  return (
    <As className={className} aria-label={As === "nav" ? label : undefined}>
      <button type="button" className="collapse-btn" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>{label}<span>{open ? "Hide" : "Show"}</span></button>
      <div className="collapse-body" id={id}>{children}</div>
    </As>
  );
}
