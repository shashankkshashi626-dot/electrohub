/** The parts of the shop an administrator controls under "Shop website". */
export const MENU = [["/", "Home"], ["/products", "Products"], ["/categories", "Categories"], ["/new-arrivals", "New Arrivals"], ["/best-sellers", "Best Sellers"], ["/projects", "Projects"], ["/compare", "Compare"], ["/tools", "Engineering Tools"], ["/resources", "Technical Resources"]] as const;

/** Home page sections in their usual order. The note says when a section stays empty and is left out. */
export const SECTIONS = {
  offers: ["Offers", "Appears while a seller runs a price offer."],
  trust: ["What you get on every product", ""],
  categories: ["Shop by category", ""],
  featured: ["Featured products", ""],
  arrivals: ["New arrivals", "Appears when products were added in the last 30 days."],
  popular: ["Popular categories", "Appears after the first orders."],
  tools: ["Engineering tools", ""],
  makers: ["Featured manufacturers", ""],
  recent: ["Recently added components and technical resources", ""],
  sell: ["Invitation to become a supplier", ""],
} as const;
export type SectionKey = keyof typeof SECTIONS;
export type Section = { key: SectionKey; shown: boolean };
export const SECTION_KEYS = Object.keys(SECTIONS) as SectionKey[];
export const MOVES = ["up", "down", "show", "hide"] as const;

/** The saved order, without sections that no longer exist and with new ones added at the end. */
export function homeLayout(saved: Section[]): Section[] {
  const known = saved.filter((s, i) => s.key in SECTIONS && saved.findIndex((x) => x.key === s.key) === i);
  return [...known, ...SECTION_KEYS.filter((key) => !known.some((s) => s.key === key)).map((key) => ({ key, shown: true }))];
}
export function changeLayout(saved: Section[], key: SectionKey, to: (typeof MOVES)[number]): Section[] {
  const list = homeLayout(saved), at = list.findIndex((s) => s.key === key);
  if (to === "show" || to === "hide") return list.map((s) => (s.key === key ? { ...s, shown: to === "show" } : s));
  const other = to === "up" ? at - 1 : at + 1;
  if (other >= 0 && other < list.length) [list[at], list[other]] = [list[other], list[at]];
  return list;
}
