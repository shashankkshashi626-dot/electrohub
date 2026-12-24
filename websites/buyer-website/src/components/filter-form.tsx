"use client";
import Form from "next/form";
import type { ReactNode } from "react";

/** Applies checkbox and radio filters at once. Typed values wait for the Apply button. */
export function FilterForm({ action, children }: { action: string; children: ReactNode }) {
  return (
    <Form action={action} scroll={false} onChange={(e) => {
      const t = e.target as unknown as HTMLInputElement;
      if (t.type === "checkbox" || t.type === "radio") t.form?.requestSubmit();
    }}>{children}</Form>
  );
}
