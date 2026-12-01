/**
 * Shop facts read from the Admin API.
 */

import { normalizeCountry } from "~/lib/markets";

interface AdminGraphql {
  graphql: (query: string) => Promise<Response>;
}

/**
 * The shop's home market (store address country), lower-cased, or null if
 * it isn't one the analysis supports or the lookup fails.
 */
export async function getShopMarket(admin: AdminGraphql): Promise<string | null> {
  try {
    const res = await admin.graphql(`#graphql
      query ShopMarket {
        shop {
          shopAddress {
            countryCodeV2
          }
        }
      }`);
    const json = (await res.json()) as {
      data?: { shop?: { shopAddress?: { countryCodeV2?: string | null } | null } };
    };
    return normalizeCountry(json.data?.shop?.shopAddress?.countryCodeV2);
  } catch (err) {
    console.error("Shop market lookup failed:", err);
    return null;
  }
}

// ================================================
// TOP PRODUCTS
// ================================================

export interface StoreProduct {
  id: string;
  title: string;
  productType: string | null;
  /** Units sold in the recent orders scanned; null when ranked without order data. */
  unitsSold: number | null;
}

type GqlJson<T> = { data?: T; errors?: unknown };

/**
 * The shop's best sellers: products ranked by units sold across the last 250
 * orders (needs the read_orders scope). Without order access, or with no sales
 * yet, falls back to the most recently updated active products.
 */
export async function getTopProducts(admin: AdminGraphql, limit = 5): Promise<StoreProduct[]> {
  const ranked = await topByOrders(admin, limit).catch((err) => {
    console.warn("Order-based ranking unavailable, using recent products:", err);
    return [] as StoreProduct[];
  });
  if (ranked.length >= limit) return ranked;

  const recent = await recentProducts(admin, limit * 2).catch((err) => {
    console.error("Product lookup failed:", err);
    return [] as StoreProduct[];
  });
  const seen = new Set(ranked.map((p) => p.id));
  return [...ranked, ...recent.filter((p) => !seen.has(p.id))].slice(0, limit);
}

async function topByOrders(admin: AdminGraphql, limit: number): Promise<StoreProduct[]> {
  const res = await admin.graphql(`#graphql
    query TopSellers {
      orders(first: 250, sortKey: CREATED_AT, reverse: true) {
        nodes {
          lineItems(first: 50) {
            nodes {
              quantity
              product { id title productType status isGiftCard }
            }
          }
        }
      }
    }`);
  const json = (await res.json()) as GqlJson<{
    orders?: {
      nodes: {
        lineItems: {
          nodes: {
            quantity: number;
            product: { id: string; title: string; productType: string | null; status: string; isGiftCard: boolean } | null;
          }[];
        };
      }[];
    };
  }>;
  if (json.errors || !json.data?.orders) throw new Error(JSON.stringify(json.errors ?? "no orders field"));

  const tally = new Map<string, StoreProduct>();
  for (const order of json.data.orders.nodes) {
    for (const li of order.lineItems.nodes) {
      const p = li.product;
      if (!p || p.status !== "ACTIVE" || p.isGiftCard) continue;
      const cur = tally.get(p.id) ?? { id: p.id, title: p.title, productType: p.productType || null, unitsSold: 0 };
      cur.unitsSold = (cur.unitsSold ?? 0) + li.quantity;
      tally.set(p.id, cur);
    }
  }
  return [...tally.values()].sort((a, b) => (b.unitsSold ?? 0) - (a.unitsSold ?? 0)).slice(0, limit);
}

async function recentProducts(admin: AdminGraphql, limit: number): Promise<StoreProduct[]> {
  const res = await admin.graphql(`#graphql
    query RecentProducts {
      products(first: ${limit}, query: "status:active", sortKey: UPDATED_AT, reverse: true) {
        nodes { id title productType isGiftCard }
      }
    }`);
  const json = (await res.json()) as GqlJson<{
    products?: { nodes: { id: string; title: string; productType: string | null; isGiftCard: boolean }[] };
  }>;
  return (json.data?.products?.nodes ?? []).filter((p) => !p.isGiftCard).map((p) => ({
    id: p.id,
    title: p.title,
    productType: p.productType || null,
    unitsSold: null,
  }));
}
