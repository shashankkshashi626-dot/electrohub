import "server-only";
import { unstable_rethrow } from "next/navigation";
import { z } from "zod";
import { UserError } from "./errors";

export type FormState = { ok?: boolean; message?: string; errors?: Record<string, string>; values?: Record<string, string | string[]>; at?: number };

const SECRET = /password|current|account_?number/i;
function collect(fd: FormData) {
  const out: Record<string, FormDataEntryValue | FormDataEntryValue[]> = {};
  for (const key of new Set(fd.keys())) {
    if (key.startsWith("$ACTION")) continue;
    const all = fd.getAll(key);
    out[key] = all.length > 1 ? all : all[0];
  }
  return out;
}
/** Validates a submitted form, runs the handler and turns problems into messages the form can show. */
export async function run<S extends z.ZodType>(fd: FormData, schema: S, handler: (data: z.output<S>) => Promise<string | void>): Promise<FormState> {
  const raw = collect(fd);
  const values = Object.fromEntries(Object.entries(raw).filter(([k, v]) => !SECRET.test(k) && (Array.isArray(v) ? v : [v]).every((x) => typeof x === "string"))) as FormState["values"];
  const at = Date.now();
  try {
    const parsed = schema.safeParse(raw);
    if (!parsed.success) {
      const errors: Record<string, string> = {};
      for (const i of parsed.error.issues) errors[i.path.join(".") || "form"] ??= i.message;
      return { ok: false, message: Object.keys(errors).length === 1 ? Object.values(errors)[0] : "Check the highlighted fields.", errors, values, at };
    }
    return { ok: true, message: (await handler(parsed.data)) || undefined, at };
  } catch (e) {
    unstable_rethrow(e);
    if (e instanceof UserError) return { ok: false, message: e.message, errors: e.fields, values, at };
    console.error("Action failed:", e);
    return { ok: false, message: "Something went wrong on our side and nothing was saved. Try again.", values, at };
  }
}
