/**
 * Big marketplaces, shared by the scoring engine (server) and the report UI (client).
 * A seller counts as one when its name contains any of these.
 */
export const BIG_PLAYERS = ["amazon", "ebay", "walmart", "target", "aliexpress", "etsy", "wayfair", "costco", "bestbuy"];

export function isBigPlayer(source: string): boolean {
  const normalized = source.toLowerCase();
  return BIG_PLAYERS.some((player) => normalized.includes(player));
}
