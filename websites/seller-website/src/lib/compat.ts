/** Rule-based check of whether two parts can be connected directly, using documented values only. */
export type Verdict = "compatible" | "incompatible" | "verify" | "insufficient";
export type Spec = { key: string; text: string; options: string[]; min: number | null; max: number | null };
export type Part = { name: string; specs: Spec[] };
export type Finding = { topic: string; verdict: Verdict; explanation: string };
export type Report = { overall: Verdict; findings: Finding[] };

export const VERDICT_LABEL: Record<Verdict, string> = {
  compatible: "Compatible", incompatible: "Incompatible", verify: "Requires additional verification", insufficient: "Insufficient data",
};
// Functions such as PWM or ADC describe pins, not a bus two chips can share.
const BUSES = ["I2C", "SMBus", "SPI", "UART", "CAN", "I2S"];

const find = (p: Part, key: string) => p.specs.find((s) => s.key === key);
const range = (p: Part, key: string) => {
  const s = find(p, key);
  return s && s.min !== null && s.max !== null ? { min: s.min, max: s.max, text: s.text } : null;
};
const rails = (p: Part): number[] => {
  const out = (find(p, "power_rails")?.options ?? []).map(Number).filter((n) => n > 0);
  const reg = range(p, "output_voltage");
  if (reg && reg.min === reg.max) out.push(reg.min);
  return out;
};
const volts = (n: number) => `${n} V`;
const list = (a: string[]) => (a.length < 2 ? a.join("") : `${a.slice(0, -1).join(", ")} and ${a.at(-1)}`);

function power(a: Part, b: Part): Finding {
  const topic = "Supply voltage";
  for (const [src, load] of [[a, b], [b, a]] as const) {
    const need = range(load, "supply_voltage"), have = rails(src);
    if (!need || !have.length) continue;
    const fits = have.filter((v) => v >= need.min && v <= need.max);
    if (fits.length) return { topic, verdict: "compatible", explanation: `${src.name} provides ${list(fits.map(volts))}, inside the ${need.text} range that ${load.name} needs.` };
  }
  const ra = range(a, "supply_voltage"), rb = range(b, "supply_voltage");
  if (!ra || !rb) {
    const missing = [!ra && a.name, !rb && b.name].filter(Boolean) as string[];
    return { topic, verdict: "insufficient", explanation: `No documented supply range for ${list(missing)}, and no documented power rail settles the question.` };
  }
  const lo = Math.max(ra.min, rb.min), hi = Math.min(ra.max, rb.max);
  if (lo <= hi) return { topic, verdict: "compatible", explanation: lo === hi ? `Both parts can run from one ${volts(lo)} supply.` : `Both parts can run from one supply between ${volts(lo)} and ${volts(hi)}.` };
  return { topic, verdict: "verify", explanation: `The supply ranges do not overlap (${a.name}: ${ra.text}; ${b.name}: ${rb.text}). Each part needs its own supply, with grounds joined.` };
}

function logic(a: Part, b: Part): Finding {
  const topic = "Logic level";
  const la = range(a, "io_voltage"), lb = range(b, "io_voltage");
  if (!la || !lb) {
    const missing = [!la && a.name, !lb && b.name].filter(Boolean) as string[];
    return { topic, verdict: "insufficient", explanation: `The logic voltage is not documented here for ${list(missing)}. Check the datasheet before you connect signal pins.` };
  }
  const lo = Math.max(la.min, lb.min), hi = Math.min(la.max, lb.max);
  if (lo <= hi) return { topic, verdict: "compatible", explanation: lo === hi ? `Both parts can use ${volts(lo)} signals.` : `Both parts accept signals between ${volts(lo)} and ${volts(hi)}.` };
  return { topic, verdict: "incompatible", explanation: `${a.name} uses ${la.text} and ${b.name} uses ${lb.text}. Connect them through a level shifter, never directly.` };
}

function bus(a: Part, b: Part): Finding {
  const topic = "Communication interface";
  const ia = find(a, "interface"), ib = find(b, "interface");
  if (!ia || !ib) {
    const missing = [!ia && a.name, !ib && b.name].filter(Boolean) as string[];
    return { topic, verdict: "insufficient", explanation: `No interface is documented for ${list(missing)}.` };
  }
  const shared = ia.options.filter((x) => BUSES.includes(x) && ib.options.includes(x));
  const hosts = [a, b].filter((p) => find(p, "processor"));
  if (shared.length) return hosts.length
    ? { topic, verdict: "compatible", explanation: `Both parts support ${list(shared)}.` }
    : { topic, verdict: "verify", explanation: `Both parts support ${list(shared)}, but neither is a controller. They can share a bus when a microcontroller or computer runs it.` };
  const step = [ia, ib].findIndex((s) => s.options.includes("STEP/DIR"));
  if (step >= 0) {
    const other = step === 0 ? b : a;
    if (hosts.includes(other))
      return { topic, verdict: "verify", explanation: `The motor driver takes STEP and DIR pulses. ${other.name} is programmable, so general-purpose output pins can normally produce them. Confirm free pins and the step rate you need.` };
  }
  // PWM is not a bus, but a driver chip that takes PWM only needs ordinary output pins from a controller.
  const pwm = [ia, ib].findIndex((s, i) => s.options.includes("PWM") && !hosts.includes([a, b][i]));
  if (pwm >= 0) {
    const driver = pwm === 0 ? a : b, other = pwm === 0 ? b : a;
    if (hosts.includes(other))
      return { topic, verdict: "verify", explanation: `${driver.name} is controlled with PWM signals. ${other.name} is programmable, so its output pins can normally produce them. Confirm that enough PWM pins are free.` };
  }
  return { topic, verdict: "incompatible", explanation: `The parts share no documented bus (${a.name}: ${ia.text}; ${b.name}: ${ib.text}).` };
}

function current(a: Part, b: Part): Finding {
  const topic = "Power budget";
  for (const [src, load] of [[a, b], [b, a]] as const) {
    const cap = range(src, "output_voltage") ? find(src, "output_current") : undefined, draw = find(load, "supply_current");
    if (cap?.max && draw?.max) {
      const mA = cap.max * 1000;
      return draw.max <= mA
        ? { topic, verdict: "compatible", explanation: `${load.name} draws ${draw.text}, within the ${cap.text} that ${src.name} can deliver.` }
        : { topic, verdict: "incompatible", explanation: `${load.name} draws ${draw.text}, more than the ${cap.text} that ${src.name} can deliver.` };
    }
  }
  return { topic, verdict: "verify", explanation: "No documented current limit covers this pair. Add up the current every part draws and compare it with what your supply or board can deliver." };
}

export function checkCompatibility(first: Part, second: Part): Report {
  const isRegulator = (p: Part) => !!find(p, "output_voltage");
  const feeds = (src: Part, load: Part) => { const out = range(src, "output_voltage"), need = range(load, "supply_voltage"); return !!out && !!need && out.min >= need.min && out.max <= need.max; };
  // With two regulators, the one whose output suits the other is the supply, whichever was picked first.
  const swap = isRegulator(first) && isRegulator(second) && !feeds(first, second) && feeds(second, first);
  const [a, b] = swap ? [second, first] : [first, second];
  const findings = isRegulator(a) || isRegulator(b) ? [power(a, b), current(a, b)] : [power(a, b), logic(a, b), bus(a, b), current(a, b)];
  if (isRegulator(a) || isRegulator(b)) {
    // A regulator only helps if its output fits the load, so a merely shared input range is not enough.
    const reg = isRegulator(a) ? a : b, load = reg === a ? b : a;
    const out = range(reg, "output_voltage"), need = range(load, "supply_voltage");
    if (out && need && (out.min < need.min || out.max > need.max))
      findings[0] = { topic: "Supply voltage", verdict: "incompatible", explanation: `${reg.name} outputs ${out.text}, outside the ${need.text} that ${load.name} needs.` };
  }
  findings.push({ topic: "Pin compatibility", verdict: "insufficient", explanation: "No pin-for-pin compatibility is documented for this pair. Follow each part's pin table." });
  // The pin note is informational: two different parts are rarely meant to be drop-in replacements.
  const core = findings.slice(0, -1).map((f) => f.verdict);
  const overall: Verdict = core.includes("incompatible") ? "incompatible"
    : core.slice(0, 3).includes("insufficient") ? "insufficient"
    : findings.slice(0, -1).some((f) => f.verdict === "verify" && f.topic !== "Power budget") ? "verify"
    : "compatible";
  return { overall, findings };
}
