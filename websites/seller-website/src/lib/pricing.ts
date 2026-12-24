export type TaxMode = "off" | "inclusive" | "exclusive";
export type PriceLine = { unitPaise: number; quantity: number; taxBps: number | null };
export type ShippingRule = { feePaise: number; freeOverPaise: number | null };

/** All amounts are integer paise. Tax is rounded per line, half up. */
export function lineAmounts(line: PriceLine, mode: TaxMode) {
  const gross = line.unitPaise * line.quantity;
  if (mode === "off" || !line.taxBps) return { subtotal: gross, tax: 0, total: gross };
  if (mode === "inclusive") {
    const tax = gross - Math.round((gross * 10000) / (10000 + line.taxBps));
    return { subtotal: gross, tax, total: gross };
  }
  const tax = Math.round((gross * line.taxBps) / 10000);
  return { subtotal: gross, tax, total: gross + tax };
}

export function shippingFee(rule: ShippingRule | null, subtotalPaise: number): number {
  if (!rule) return 0;
  return rule.freeOverPaise !== null && subtotalPaise >= rule.freeOverPaise ? 0 : rule.feePaise;
}

/** Totals for the part of an order that one seller fulfils. */
export function sellerTotals(lines: PriceLine[], mode: TaxMode, shipping: ShippingRule | null) {
  const parts = lines.map((l) => lineAmounts(l, mode));
  const subtotal = parts.reduce((a, p) => a + p.subtotal, 0);
  const tax = parts.reduce((a, p) => a + p.tax, 0);
  const ship = shippingFee(shipping, subtotal);
  return { subtotal, tax, shipping: ship, total: parts.reduce((a, p) => a + p.total, 0) + ship, lines: parts };
}

export const commission = (subtotalPaise: number, bps: number | null) =>
  bps === null ? null : Math.round((subtotalPaise * bps) / 10000);
