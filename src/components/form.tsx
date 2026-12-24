"use client";
import { createContext, type ReactNode, useActionState, useContext, useEffect, useId, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { fitUploads, UPLOAD_LIMIT, uploadSize } from "@/lib/fit-uploads";
import type { FormState } from "@/server/action";

type Action = (prev: FormState, fd: FormData) => Promise<FormState>;
const Ctx = createContext<FormState>({});

/** Shows the action's result, keeps what was typed after an error and moves focus to the first problem. */
export function ActionForm({ action, children, className = "form", confirm, quiet, resetOnSuccess = false }: { action: Action; children: ReactNode; className?: string; confirm?: string; quiet?: boolean; resetOnSuccess?: boolean }) {
  const [state, dispatch] = useActionState(action, {});
  const ref = useRef<HTMLFormElement>(null), checked = useRef(false);
  const [upload, setUpload] = useState<{ text: string; bad: boolean } | null>(null);
  useEffect(() => {
    if (state.ok === false) ref.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [state.at, state.ok]);
  return (
    <Ctx value={state}>
      <form ref={ref} action={dispatch} className={className} noValidate key={resetOnSuccess && state.ok ? state.at : undefined}
        onSubmit={(e) => {
          if (checked.current) { checked.current = false; return; }
          if (confirm && !window.confirm(confirm)) { e.preventDefault(); return; }
          setUpload(null);
          const form = e.currentTarget, button = (e.nativeEvent as SubmitEvent).submitter;
          if (uploadSize(form) <= UPLOAD_LIMIT) return;
          e.preventDefault();
          setUpload({ text: "Making your photos smaller…", bad: false });
          void fitUploads(form).then((problem) => {
            setUpload(problem ? { text: problem, bad: true } : null);
            if (!problem) { checked.current = true; form.requestSubmit(button); }
          });
        }}>
        {children}
        {upload ? <p className={`form-message ${upload.bad ? "bad" : "good"}`} role={upload.bad ? "alert" : "status"}>{upload.text}</p> : <p className={state.message && !(quiet && state.ok) ? `form-message ${state.ok ? "good" : "bad"}` : "form-message empty"} role={state.ok === false ? "alert" : "status"}>
          {quiet && state.ok ? "" : state.message}
        </p>}
      </form>
    </Ctx>
  );
}

type Base = { name: string; label: string; hint?: ReactNode; required?: boolean; defaultValue?: string | number | null };
function useField(name: string, hint?: ReactNode) {
  const id = useId(), state = useContext(Ctx), error = state.errors?.[name], value = state.values?.[name];
  return { id, error, value: typeof value === "string" ? value : undefined, all: value, at: state.at, described: [error && `${id}-e`, hint && `${id}-h`].filter(Boolean).join(" ") || undefined };
}
function Wrap({ id, label, hint, error, required, children }: { id: string; label: string; hint?: ReactNode; error?: string; required?: boolean; children: ReactNode }) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}{!required && <span className="optional"> (optional)</span>}</label>
      {children}
      {hint && <p className="hint" id={`${id}-h`}>{hint}</p>}
      {error && <p className="error" id={`${id}-e`}>{error}</p>}
    </div>
  );
}
export function Field({ name, label, hint, required = true, defaultValue, ...rest }: Base & Omit<React.InputHTMLAttributes<HTMLInputElement>, "defaultValue">) {
  const f = useField(name, hint);
  return (
    <Wrap {...{ id: f.id, label, hint, error: f.error, required }}>
      <input {...rest} id={f.id} name={name} required={required} defaultValue={f.value ?? defaultValue ?? ""} aria-invalid={!!f.error || undefined} aria-describedby={f.described} />
    </Wrap>
  );
}
export function Area({ name, label, hint, required = true, defaultValue, rows = 4 }: Base & { rows?: number }) {
  const f = useField(name, hint);
  return (
    <Wrap {...{ id: f.id, label, hint, error: f.error, required }}>
      <textarea id={f.id} name={name} rows={rows} required={required} defaultValue={f.value ?? defaultValue ?? ""} aria-invalid={!!f.error || undefined} aria-describedby={f.described} />
    </Wrap>
  );
}
export type Option = { value: string; label: string } | string;
export function Select({ name, label, hint, required = true, defaultValue, options, placeholder = "Choose one" }: Base & { options: readonly Option[]; placeholder?: string }) {
  const f = useField(name, hint), v = f.value ?? defaultValue ?? "";
  return (
    <Wrap {...{ id: f.id, label, hint, error: f.error, required }}>
      <select key={`${f.at}-${v}`} id={f.id} name={name} required={required} defaultValue={v} aria-invalid={!!f.error || undefined} aria-describedby={f.described}>
        <option value="">{placeholder}</option>
        {options.map((o) => (typeof o === "string" ? <option key={o}>{o}</option> : <option key={o.value} value={o.value}>{o.label}</option>))}
      </select>
    </Wrap>
  );
}
export function Check({ name, label, defaultChecked, value, type = "checkbox" }: { name: string; label: ReactNode; defaultChecked?: boolean; value?: string; type?: "checkbox" | "radio" }) {
  const f = useField(name), kept = f.at && f.all !== undefined ? (Array.isArray(f.all) ? f.all.includes(value ?? "on") : f.all === (value ?? "on")) : undefined;
  return (
    <div className="check">
      <label><input key={String(f.at)} type={type} name={name} value={value} defaultChecked={kept ?? defaultChecked} aria-invalid={!!f.error || undefined} /><span>{label}</span></label>
      {f.error && type === "checkbox" && !value && <p className="error">{f.error}</p>}
    </div>
  );
}
export function FileField({ name, label, hint, required = true, accept, multiple }: Base & { accept: string; multiple?: boolean }) {
  const f = useField(name, hint);
  return (
    <Wrap {...{ id: f.id, label, hint, error: f.error, required }}>
      <input type="file" id={f.id} name={name} accept={accept} multiple={multiple} required={required} aria-invalid={!!f.error || undefined} aria-describedby={f.described} />
    </Wrap>
  );
}
export function Submit({ children, tone = "primary", small, disabled, name, value }: { children: ReactNode; tone?: "primary" | "blue" | "plain" | "danger" | "link"; small?: boolean; disabled?: boolean; name?: string; value?: string }) {
  const { pending } = useFormStatus();
  return <button type="submit" name={name} value={value} disabled={pending || disabled} aria-busy={pending || undefined} className={tone === "link" ? "linkish" : `btn ${tone}${small ? " small" : ""}`}>{children}</button>;
}
export function Hidden(values: Record<string, string>) {
  return <>{Object.entries(values).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}</>;
}
/** Submits the surrounding form as soon as a choice changes; the button stays for keyboards without JavaScript. */
export function AutoSubmitSelect({ name, label, value, options }: { name: string; label: string; value: string; options: { value: string; label: string }[] }) {
  const id = useId();
  return (
    <div className="inline-select">
      <label htmlFor={id}>{label}</label>
      <select id={id} name={name} defaultValue={value} onChange={(e) => e.currentTarget.form?.requestSubmit()}>{options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
      <noscript><button className="btn plain small">Apply</button></noscript>
    </div>
  );
}
/** Repeats a group of fields, for specification and document rows. */
export function Repeater({ initial, addLabel, render }: { initial: number; addLabel: string; render: ReactNode[] }) {
  const state = useContext(Ctx);
  const [shown, setShown] = useState(initial);
  const filled = render.reduce<number>((n, _, i) => (Object.entries(state.values ?? {}).some(([k, v]) => k.endsWith(`.${i}`) && !/_(kind|type)\./.test(k) && v) ? i + 1 : n), 0);
  const n = Math.max(shown, filled);
  return (
    <div className="repeater">
      {render.map((r, i) => <div key={i} hidden={i >= n} className="repeat-row">{r}</div>)}
      {n < render.length && <button type="button" className="btn plain small" onClick={() => setShown(n + 1)}>{addLabel}</button>}
    </div>
  );
}
