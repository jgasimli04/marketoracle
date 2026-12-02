/**
 * Agentic Fit audit: reads the shop's catalog, policies and order pace from the
 * Admin API, scores them (app/lib/agentic.ts) and keeps each audit per shop.
 *
 * Audits only read the shop's own data, so they don't call paid data sources and
 * don't count toward the monthly analysis allowance.
 */

import prisma from "../db.server";
import { AUDIT_PRODUCTS, scoreAgenticFit } from "~/lib/agentic";
import type { AgenticFitReport, CatalogFacts, OrderFacts, ProductFacts, StoreFacts } from "~/lib/agentic";

interface AdminGraphql {
  graphql: (query: string, options?: { variables?: Record<string, unknown> }) => Promise<Response>;
}

type GqlJson<T> = { data?: T; errors?: unknown };
/** Orders older than this are hidden without the read_all_orders scope. */
const ORDER_WINDOW_DAYS = 60;

// ================================================
// ADMIN API READS
// ================================================

const PRODUCTS_QUERY = `#graphql
  query AgenticCatalog($first: Int!) {
    shop { name }
    productsCount(query: "status:active") { count }
    products(first: $first, query: "status:active", sortKey: UPDATED_AT, reverse: true) {
      nodes {
        id
        title
        description(truncateAt: 4000)
        productType
        category { fullName }
        tags
        isGiftCard
        seo { title description }
        media(first: 10) { nodes { mediaContentType alt } }
        variants(first: 10) { nodes { sku barcode } }
        faq: metafield(namespace: "market_oracle", key: "faq") { id }
      }
    }
  }`;

interface ProductNode {
  id: string;
  title: string;
  description: string;
  productType: string | null;
  category: { fullName: string } | null;
  tags: string[];
  isGiftCard: boolean;
  seo: { title: string | null; description: string | null };
  media: { nodes: { mediaContentType: string; alt: string | null }[] };
  variants: { nodes: { sku: string | null; barcode: string | null }[] };
  faq: { id: string } | null;
}

/** An FAQ block Oraken wrote into the description, or any FAQ heading the merchant added. */
const FAQ_IN_TEXT = /\b(frequently asked questions|faqs?)\b/i;

async function readCatalog(admin: AdminGraphql) {
  const res = await admin.graphql(PRODUCTS_QUERY, { variables: { first: AUDIT_PRODUCTS } });
  const json = (await res.json()) as GqlJson<{
    shop: { name: string };
    productsCount: { count: number } | null;
    products: { nodes: ProductNode[] };
  }>;
  if (!json.data?.products) throw new Error(`Catalog read failed: ${JSON.stringify(json.errors ?? "no data")}`);

  const products: ProductFacts[] = json.data.products.nodes
    .filter((p) => !p.isGiftCard)
    .map((p) => ({
      id: p.id,
      title: p.title,
      description: p.description ?? "",
      productType: p.productType || null,
      category: p.category?.fullName ?? null,
      tags: p.tags ?? [],
      seoTitle: p.seo?.title ?? null,
      seoDescription: p.seo?.description ?? null,
      images: p.media.nodes.filter((m) => m.mediaContentType === "IMAGE").map((m) => ({ alt: m.alt })),
      variants: p.variants.nodes,
      hasFaq: p.faq !== null || FAQ_IN_TEXT.test(p.description ?? ""),
    }));

  return {
    shopName: json.data.shop?.name ?? "Your store",
    activeProducts: json.data.productsCount?.count ?? null,
    products,
  };
}

/** Policies and contact email. Read separately so a refused field doesn't sink the catalog read. */
async function readStore(admin: AdminGraphql): Promise<StoreFacts> {
  try {
    const res = await admin.graphql(`#graphql
      query AgenticStore {
        shop {
          contactEmail
          shopPolicies { type body }
        }
      }`);
    const json = (await res.json()) as GqlJson<{
      shop: { contactEmail: string | null; shopPolicies: { type: string; body: string | null }[] };
    }>;
    const shop = json.data?.shop;
    if (!shop) throw new Error(JSON.stringify(json.errors ?? "no shop"));
    const has = (type: string) => shop.shopPolicies.some((p) => p.type === type && (p.body ?? "").trim().length > 0);
    return {
      checks: {
        refund: has("REFUND_POLICY"),
        shipping: has("SHIPPING_POLICY"),
        privacy: has("PRIVACY_POLICY"),
        terms: has("TERMS_OF_SERVICE"),
        contact: Boolean(shop.contactEmail?.trim()),
      },
    };
  } catch (err) {
    console.error("Store policy lookup failed:", err);
    return { checks: null };
  }
}

/** Order pace over the window the app can see. */
async function readOrders(admin: AdminGraphql, now: Date): Promise<OrderFacts> {
  try {
    const res = await admin.graphql(`#graphql
      query AgenticOrders {
        orders(first: 250, sortKey: CREATED_AT, reverse: true) {
          nodes { createdAt }
        }
      }`);
    const json = (await res.json()) as GqlJson<{ orders: { nodes: { createdAt: string }[] } }>;
    const nodes = json.data?.orders?.nodes;
    if (!nodes) throw new Error(JSON.stringify(json.errors ?? "no orders"));

    // A full page means the window is shorter than 60 days: measure it from the oldest order.
    let windowDays = ORDER_WINDOW_DAYS;
    if (nodes.length === 250) {
      const oldest = new Date(nodes[nodes.length - 1].createdAt).getTime();
      windowDays = Math.max(1, Math.ceil((now.getTime() - oldest) / 86_400_000));
    }
    return { perDay: nodes.length / windowDays, scanned: nodes.length, windowDays };
  } catch (err) {
    console.error("Order pace lookup failed:", err);
    return { perDay: null, scanned: 0, windowDays: ORDER_WINDOW_DAYS };
  }
}

export class EmptyCatalogError extends Error {
  constructor() {
    super("No active products to audit");
    this.name = "EmptyCatalogError";
  }
}

export async function runAgenticAudit(admin: AdminGraphql): Promise<AgenticFitReport> {
  const now = new Date();
  const [catalog, store, orders] = await Promise.all([readCatalog(admin), readStore(admin), readOrders(admin, now)]);
  if (catalog.products.length === 0) throw new EmptyCatalogError();
  const facts: CatalogFacts = { ...catalog, store, orders };
  return scoreAgenticFit(facts, now);
}

// ================================================
// PERSISTENCE
// ================================================

export interface SavedAudit {
  id: string;
  createdAt: string;
  report: AgenticFitReport;
}

export async function saveAudit(shop: string, report: AgenticFitReport): Promise<string> {
  const row = await prisma.agenticAudit.create({
    data: {
      shop,
      readinessScore: report.readiness.score,
      automationScore: report.automation.score,
      result: JSON.stringify(report),
    },
    select: { id: true },
  });
  return row.id;
}

/** The latest audits, newest first. */
export async function latestAudits(shop: string, limit = 2): Promise<SavedAudit[]> {
  const rows = await prisma.agenticAudit.findMany({
    where: { shop },
    orderBy: { createdAt: "desc" },
    take: limit,
  });
  return rows.flatMap((r) => {
    try {
      return [{ id: r.id, createdAt: r.createdAt.toISOString(), report: JSON.parse(r.result) as AgenticFitReport }];
    } catch {
      return [];
    }
  });
}
