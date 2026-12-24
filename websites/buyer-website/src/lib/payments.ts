/** Ways to pay online. The keys are Razorpay's own method names. */
export const ONLINE = {
  upi: ["UPI", "Google Pay, PhonePe, Paytm and other UPI apps"],
  card: ["Credit or debit card", "Visa, Mastercard, RuPay and other cards"],
  netbanking: ["Net banking", "Log in to your bank and approve the payment"],
  wallet: ["Wallet", "Pay from a mobile wallet balance"],
  emi: ["EMI", "Pay monthly with a card that offers EMI"],
  paylater: ["Pay later", "Buy now and pay later, if a provider has approved you"],
} as const satisfies Record<string, readonly [string, string]>;
export type OnlineMethod = keyof typeof ONLINE;
export const ONLINE_METHODS = Object.keys(ONLINE) as OnlineMethod[];
export const isOnline = (v: unknown): v is OnlineMethod => ONLINE_METHODS.includes(v as OnlineMethod);
export const offered = (hidden: string[]) => ONLINE_METHODS.filter((m) => !hidden.includes(m));

/** Puts the customer's choice first in the payment window. The other offered methods stay below it, in case the first does not work. */
export const windowConfig = (chosen: OnlineMethod, methods: OnlineMethod[]) => ({
  display: {
    blocks: { chosen: { name: `Pay with ${ONLINE[chosen][0]}`, instruments: [{ method: chosen }] } },
    sequence: ["block.chosen"],
    hide: ONLINE_METHODS.filter((m) => !methods.includes(m)).map((method) => ({ method })),
    preferences: { show_default_blocks: true },
  },
});
