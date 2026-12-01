/**
 * Turns a store's product title into a search keyword the analysis can use.
 * "Ergonomic Posture Corrector - Adjustable, Black (Size M)" → "ergonomic posture corrector"
 */

const MAX_WORDS = 5;

// Variant and packaging words that narrow a title past what shoppers search for.
const NOISE = new Set([
  "new", "sale", "hot", "best", "seller", "bestseller", "official", "original", "premium", "deluxe",
  "pack", "pcs", "piece", "pieces", "set", "bundle", "size", "color", "colour",
  "small", "medium", "large", "xl", "xxl", "xs", "s", "m", "l",
  "black", "white", "grey", "gray", "red", "blue", "green", "pink", "beige", "brown", "navy",
]);

export function titleToKeyword(title: string): string {
  // Keep the part before a separator: dashes, pipes, slashes, commas, colons, brackets.
  const head = title.split(/\s[-\u2013\u2014|/]\s|[,:([{|]/)[0] ?? title;
  const words = head
    .toLowerCase()
    .replace(/[™®©]/g, "")
    .replace(/[^\p{L}\p{N}\s'&-]/gu, " ")
    .split(/\s+/)
    .filter((w) => w && !NOISE.has(w) && !/^\d+(x|pc|pcs|ml|oz|g|kg|cm|mm|in)?$/.test(w));
  const kw = words.slice(0, MAX_WORDS).join(" ").trim();
  return kw.length >= 2 ? kw : title.trim().toLowerCase().slice(0, 60);
}
