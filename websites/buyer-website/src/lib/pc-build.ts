/** Checks whether chosen computer parts fit together, using documented values only. Anything not documented is said to be unknown. */
import type { Spec, Verdict } from "./compat";

export const SLOTS = [
  { key: "cpu", label: "Processor", needed: true },
  { key: "board", label: "Motherboard", needed: true },
  { key: "memory", label: "Memory", needed: true, many: 4 },
  { key: "gpu", label: "Graphics card" },
  { key: "ssd", label: "Solid state drive" },
  { key: "hdd", label: "Hard drive" },
  { key: "psu", label: "Power supply", needed: true },
  { key: "case", label: "Case", needed: true },
  { key: "cooler", label: "Processor cooler" },
  { key: "fan", label: "Case fan", many: 4 },
] as const;
export type Slot = (typeof SLOTS)[number]["key"];
export type BuildPart = { name: string; specs: Pick<Spec, "key" | "text" | "options">[] };
export type Build = Partial<Record<Slot, BuildPart>>;
export type BuildFinding = { topic: string; verdict: Exclude<Verdict, "insufficient">; explanation: string };

const spec = (p: BuildPart | undefined, key: string) => p?.specs.find((s) => s.key === key);
const text = (p: BuildPart | undefined, key: string) => spec(p, key)?.text ?? "";
const options = (p: BuildPart | undefined, key: string) => spec(p, key)?.options ?? [];
const number = (s: string, re: RegExp) => { const m = re.exec(s); return m ? Number(m[1].replace(/,/g, "")) : null; };
/** The longest side in millimetres. Pages list sides in different orders, so the longest is the safe one to test. */
const longest = (p: BuildPart) => { const m = /^([\d.]+(?: × [\d.]+)+) mm/.exec(text(p, "dimensions")); return m ? Math.max(...m[1].split(" × ").map(Number)) : null; };
const ddr = (...s: string[]) => /DDR\d/.exec(s.join(" "))?.[0] ?? null;

/** Which place in a computer a product takes, or null when it is not a computer part. */
export function slotOf(specs: BuildPart["specs"]): Slot | null {
  const p = { name: "", specs }, fn = options(p, "function")[0];
  if (fn === "Cooling") return spec(p, "socket") ? "cooler" : "fan";
  return ({ Processor: "cpu", Motherboard: "board", Memory: "memory", "Graphics card": "gpu", SSD: "ssd", "Hard drive": "hdd", "Power supply": "psu", Case: "case" } as Record<string, Slot>)[fn] ?? null;
}

export function checkBuild(b: Build, memoryModules = 1): BuildFinding[] {
  const out: BuildFinding[] = [];
  const add = (topic: string, verdict: BuildFinding["verdict"], explanation: string) => out.push({ topic, verdict, explanation });
  const unknown = (topic: string, what: string) => add(topic, "verify", `${what} Check the makers' pages before you order.`);

  if (b.cpu && b.board) {
    const c = options(b.cpu, "socket"), m = options(b.board, "socket");
    if (!c.length || !m.length) unknown("Processor and motherboard", "The socket is not documented for both parts.");
    else if (c.some((x) => m.includes(x))) add("Processor and motherboard", "compatible", `Both use socket ${c.find((x) => m.includes(x))}.`);
    else add("Processor and motherboard", "incompatible", `The processor uses socket ${c.join(" or ")}, but the motherboard has ${m.join(" or ")}.`);
  }
  if (b.memory && b.board) {
    const have = ddr(text(b.memory, "speed"), text(b.memory, "memory")), need = ddr(text(b.board, "memory")), slots = number(text(b.board, "memory"), /^(\d+) ×/);
    if (!have || !need) unknown("Memory", "The memory type is not documented for both parts.");
    else if (have !== need) add("Memory", "incompatible", `The memory is ${have}, but the motherboard takes ${need}.`);
    else if (slots !== null && memoryModules > slots) add("Memory", "incompatible", `You chose ${memoryModules} modules, but the motherboard has ${slots} slots.`);
    else add("Memory", "compatible", `The motherboard takes ${need}.${slots === null ? "" : ` ${memoryModules} of its ${slots} slots will be used.`}`);
  }
  if (b.board && b.case) {
    const size = options(b.board, "form_factor"), fits = options(b.case, "form_factor");
    if (!size.length || !fits.length) unknown("Motherboard and case", "The motherboard size is not documented for both parts.");
    else if (size.some((x) => fits.includes(x))) add("Motherboard and case", "compatible", `The case takes ${size[0]} motherboards.`);
    else add("Motherboard and case", "incompatible", `The motherboard is ${size[0]}, but the case takes ${fits.join(", ")}.`);
  }
  if (b.gpu && b.case) {
    const len = longest(b.gpu), max = number(text(b.case, "clearance"), /graphics card ([\d.]+) mm/i);
    if (len === null || max === null) unknown("Graphics card and case", "The card's length or the space in the case is not documented.");
    else if (len <= max) add("Graphics card and case", "compatible", `The card is ${len} mm long and the case has room for ${max} mm.`);
    else add("Graphics card and case", "incompatible", `The card is ${len} mm long, but the case has room for ${max} mm.`);
  }
  if (b.gpu && b.psu) {
    const need = number(text(b.gpu, "psu_advice"), /([\d,]+) W/), have = number(text(b.psu, "power_rating"), /([\d,]+) W/);
    if (need === null || have === null) unknown("Power", "The recommended or available power is not documented.");
    else if (have >= need) add("Power", "compatible", `The graphics card's maker recommends ${need} W and this supply gives ${have} W.`);
    else add("Power", "incompatible", `The graphics card's maker recommends ${need} W, but this supply gives ${have} W.`);
  }
  if (b.cooler && (b.cpu || b.board)) {
    const fits = options(b.cooler, "socket"), socket = [...options(b.cpu, "socket"), ...options(b.board, "socket")];
    if (!socket.length) unknown("Cooler socket", "The processor's socket is not documented.");
    else if (socket.some((x) => fits.includes(x))) add("Cooler socket", "compatible", `The cooler fits socket ${socket.find((x) => fits.includes(x))}.`);
    else add("Cooler socket", "incompatible", `The cooler does not list socket ${socket[0]}.`);
  }
  if (b.cooler && b.case) {
    const size = longest(b.cooler), max = number(text(b.case, "clearance"), /processor cooler ([\d.]+) mm/i);
    if (size === null || max === null) unknown("Cooler and case", "The cooler's size or the space in the case is not documented.");
    else if (size <= max) add("Cooler and case", "compatible", `The cooler's longest side is ${size} mm and the case has room for ${max} mm.`);
    else unknown("Cooler and case", `The cooler's longest side is ${size} mm and the case has room for ${max} mm.`);
  }
  if (b.ssd && b.board) {
    const size = options(b.ssd, "form_factor")[0] ?? "", slots = text(b.board, "storage_slots");
    if (size.startsWith("M.2") && slots.includes("M.2")) add("Solid state drive", "compatible", "The motherboard has an M.2 slot for it.");
    else if (options(b.ssd, "connection").includes("SATA") && slots.includes("SATA")) add("Solid state drive", "compatible", "It connects to a SATA port on the motherboard.");
    else unknown("Solid state drive", "The motherboard's page does not show a matching connection.");
  }
  if (b.hdd && b.board) {
    if (options(b.hdd, "connection").includes("SATA") && text(b.board, "storage_slots").includes("SATA")) add("Hard drive", "compatible", "It connects to a SATA port on the motherboard.");
    else unknown("Hard drive", "The motherboard's page does not show a matching connection.");
  }
  if (b.cpu && !b.gpu) {
    if (text(b.cpu, "graphics")) add("Picture on screen", "compatible", `The processor has its own graphics (${text(b.cpu, "graphics")}), so a graphics card is a choice, not a must.`);
    else unknown("Picture on screen", "No graphics card is chosen, and built-in graphics are not documented for this processor.");
  }
  if (b.cpu && !b.cooler) unknown("Cooling", "No cooler is chosen. Some processors have one in the box and some do not.");
  return out;
}

/** What a working computer still lacks. */
export const missing = (b: Build): string[] => [...SLOTS.filter((s) => "needed" in s && !b[s.key]).map((s) => s.label.toLowerCase()), ...(b.ssd || b.hdd ? [] : ["a drive for storage"])];
