/**
 * Lowercases and joins numbers to their units so "3.3 V", "3.3V", "16-bit" and "16 bit" all match.
 * @param {string} s
 */
export function normalise(s) {
  return s
    .toLowerCase()
    .replace(/[‐-–—]/g, "-")
    .replace(/i²c/g, "i2c")
    .replace(/(\d)[\s-]+(?=(v|a|ma|mhz|ghz|khz|bit|kb|gb|pin|mm|w)\b)/g, "$1")
    .replace(/[^a-z0-9.+/\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
/** @param {(string|null|undefined)[]} parts */
export function searchText(parts) {
  return normalise(parts.filter(Boolean).join(" \n "));
}
/** @param {string} query @returns {string[]} */
export function searchTerms(query) {
  return [...new Set(normalise(query).split(" ").filter((t) => /[a-z0-9]/.test(t)))].slice(0, 8);
}
