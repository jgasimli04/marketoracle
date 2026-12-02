/**
 * Agentic Fit scoring: how ready a store is for AI shopping agents (readiness),
 * and which store operations suit AI agents (automation fit).
 *
 * Pure functions over catalog facts read from the Admin API. Shared by the server
 * (scoring) and the Agentic Fit page (the "How this is scored" table), so it must
 * stay free of server-only imports.
 */

// ================================================
// INPUT FACTS
// ================================================

/** One product as the audit sees it. */
export interface ProductFacts {
  id: string;
  title: string;
  /** Plain-text description. */
  description: string;
  productType: string | null;
  /** Standard product taxonomy path, e.g. "Apparel & Accessories > Clothing > Shirts". */
  category: string | null;
  tags: string[];
  seoTitle: string | null;
  seoDescription: string | null;
  /** Image media only. */
  images: { alt: string | null }[];
  variants: { sku: string | null; barcode: string | null }[];
  /** An FAQ written by Oraken (metafield) or one found in the description. */
  hasFaq: boolean;
}

export type StoreCheckId = "refund" | "shipping" | "privacy" | "terms" | "contact";

export interface StoreFacts {
  /** Null when the policies couldn't be read. */
  checks: Record<StoreCheckId, boolean> | null;
}

export interface OrderFacts {
  /** Orders per day over the window the app can see. Null without order access. */
  perDay: number | null;
  scanned: number;
  windowDays: number;
}

export interface CatalogFacts {
  shopName: string;
  /** All active products; may be more than were checked. Null if the count failed. */
  activeProducts: number | null;
  products: ProductFacts[];
  store: StoreFacts;
  orders: OrderFacts;
}

// ================================================
// READINESS CHECKS
// ================================================

export type ReadinessCheckId =
  | "description"
  | "identifiers"
  | "category"
  | "images"
  | "title"
  | "seo"
  | "faq"
  | "attributes";

export interface ReadinessCheck {
  id: ReadinessCheckId;
  label: string;
  /** Points out of 100 for one product. */
  weight: number;
  /** What earns full and half credit. */
  rule: string;
  /** Why an AI shopping agent cares. */
  why: string;
  /** What to do about a gap. */
  fix: string;
}

export const READINESS_CHECKS: ReadinessCheck[] = [
  {
    id: "description",
    label: "Description depth",
    weight: 20,
    rule: "Full: 300+ characters. Half: 100+.",
    why: "Agents answer shopper questions from your description. Thin copy means they guess or skip you.",
    fix: "Write longer descriptions that cover materials, sizing, use cases and what's in the box.",
  },
  {
    id: "identifiers",
    label: "Product identifiers",
    weight: 15,
    rule: "Full: every variant has a barcode (GTIN). Half: every variant has a SKU.",
    why: "Agents match the same product across stores by GTIN. Without one, your offer can't be compared or cited.",
    fix: "Add GTIN barcodes (UPC, EAN or ISBN) to every variant.",
  },
  {
    id: "category",
    label: "Standard category",
    weight: 15,
    rule: "Full: Shopify standard product category set. Half: product type only.",
    why: "The standard taxonomy is what agent catalogs index by. A custom type alone is invisible to them.",
    fix: "Set a Shopify standard product category on each product.",
  },
  {
    id: "images",
    label: "Images with alt text",
    weight: 15,
    rule: "Full: has images and every image has alt text. Half: images without full alt text.",
    why: "Agents read alt text to know what an image shows. No alt text, no visual evidence.",
    fix: "Add alt text that names the product, color and angle to every image.",
  },
  {
    id: "title",
    label: "Clear title",
    weight: 10,
    rule: "Full: 15 to 150 characters, not all caps. Half: 5 to 14 characters.",
    why: "The title is the first thing an agent matches a request against.",
    fix: "Use titles that say what the product is, plus the key attribute (size, material, model).",
  },
  {
    id: "seo",
    label: "Search summary",
    weight: 10,
    rule: "Full: SEO description of 50+ characters. Half: SEO title only.",
    why: "Agents that browse the web read your meta description as the one-line summary.",
    fix: "Fill in the search engine listing description for each product.",
  },
  {
    id: "faq",
    label: "Buyer FAQ",
    weight: 10,
    rule: "Full: an FAQ in the description or the Oraken FAQ metafield.",
    why: "Question-and-answer pairs are the easiest content for an agent to quote back to a shopper.",
    fix: "Add a buyer FAQ. Market Analyze Outlook reports can write one into a product for you.",
  },
  {
    id: "attributes",
    label: "Tags",
    weight: 5,
    rule: "Full: 3+ tags. Half: 1 or 2.",
    why: "Tags give agents extra attributes to filter on, like style, season or audience.",
    fix: "Tag products with style, audience, season and use case.",
  },
];

export const STORE_CHECKS: { id: StoreCheckId; label: string; fix: string }[] = [
  { id: "refund", label: "Refund policy", fix: "Publish a refund policy so agents can tell shoppers how returns work." },
  { id: "shipping", label: "Shipping policy", fix: "Publish a shipping policy so agents can quote delivery times and costs." },
  { id: "privacy", label: "Privacy policy", fix: "Publish a privacy policy. Agent checkouts expect one." },
  { id: "terms", label: "Terms of service", fix: "Publish terms of service. Agent checkouts expect them." },
  { id: "contact", label: "Contact email", fix: "Set a customer contact email so agents can route questions they can't answer." },
];

/** Share of readiness that comes from products; the rest comes from store policies. */
export const PRODUCT_SHARE = 0.75;

type Credit = 0 | 0.5 | 1;

const textLength = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim().length;

function isShouting(title: string) {
  const letters = title.replace(/[^\p{L}]/gu, "");
  return letters.length >= 8 && letters === letters.toUpperCase();
}

/** Credit one product earns on one check. */
export function creditFor(id: ReadinessCheckId, p: ProductFacts): Credit {
  switch (id) {
    case "description": {
      const n = textLength(p.description);
      return n >= 300 ? 1 : n >= 100 ? 0.5 : 0;
    }
    case "identifiers": {
      if (p.variants.length === 0) return 0;
      if (p.variants.every((v) => textLength(v.barcode) >= 8)) return 1;
      return p.variants.every((v) => textLength(v.sku) > 0) ? 0.5 : 0;
    }
    case "category":
      return p.category ? 1 : p.productType ? 0.5 : 0;
    case "images": {
      if (p.images.length === 0) return 0;
      return p.images.every((i) => textLength(i.alt) > 0) ? 1 : 0.5;
    }
    case "title": {
      const n = textLength(p.title);
      if (n >= 15 && n <= 150 && !isShouting(p.title)) return 1;
      return n >= 5 ? 0.5 : 0;
    }
    case "seo":
      return textLength(p.seoDescription) >= 50 ? 1 : textLength(p.seoTitle) > 0 ? 0.5 : 0;
    case "faq":
      return p.hasFaq ? 1 : 0;
    case "attributes":
      return p.tags.length >= 3 ? 1 : p.tags.length >= 1 ? 0.5 : 0;
  }
}

export function productScore(p: ProductFacts): number {
  return READINESS_CHECKS.reduce((sum, c) => sum + c.weight * creditFor(c.id, p), 0);
}

// ================================================
// AUTOMATION AREAS
// ================================================

export type AutomationAreaId = "support" | "catalog" | "merchandising" | "orders";
export type FitLevel = "STRONG" | "PARTIAL" | "NOT_YET";

export interface AutomationArea {
  id: AutomationAreaId;
  label: string;
  /** What an agent would take on. */
  handles: string;
  /** How the score is built, for the scoring table. */
  basis: string;
}

export const AUTOMATION_AREAS: AutomationArea[] = [
  {
    id: "support",
    label: "Customer support agent",
    handles: "Order status, shipping and return questions, product questions.",
    basis: "Half knowledge an agent can answer from (descriptions, FAQs, policies), half order volume.",
  },
  {
    id: "catalog",
    label: "Catalog content agent",
    handles: "Descriptions, alt text, SEO fields, tags and categories.",
    basis: "60% how much content is missing, 40% catalog size.",
  },
  {
    id: "merchandising",
    label: "Pricing and merchandising agent",
    handles: "Price checks against the market, collection sorting, restock flags.",
    basis: "50% order volume, 30% catalog size, 20% variants per product.",
  },
  {
    id: "orders",
    label: "Order operations agent",
    handles: "Fulfillment follow-ups, delay notices, address and fraud checks.",
    basis: "80% order volume, 20% SKU coverage.",
  },
];

export const FIT_LEVEL_LABEL: Record<FitLevel, string> = {
  STRONG: "Strong fit",
  PARTIAL: "Partial fit",
  NOT_YET: "Not yet",
};

/** Products checked per audit. Keeps the Admin API query under its cost limit. */
export const AUDIT_PRODUCTS = 50;

/** Scale anchors: these values score 100. */
export const ORDERS_PER_DAY_FULL = 50;
export const PRODUCTS_FULL = 500;

const clamp = (n: number) => Math.max(0, Math.min(100, n));
/** Log scale so the first few hundred orders or products matter most. */
const logScale = (n: number, full: number) => clamp((Math.log10(1 + Math.max(0, n)) / Math.log10(1 + full)) * 100);

export const fitLevel = (score: number): FitLevel => (score >= 65 ? "STRONG" : score >= 40 ? "PARTIAL" : "NOT_YET");

// ================================================
// REPORT
// ================================================

export type ReadinessBand = "READY" | "PARTIAL" | "LOW";

export const READINESS_BAND: Record<ReadinessBand, { label: string; tone: "ENTER" | "WAIT" | "AVOID"; summary: string }> = {
  READY: {
    label: "Agent ready",
    tone: "ENTER",
    summary: "AI shopping agents can find, understand and recommend most of your catalog.",
  },
  PARTIAL: {
    label: "Partly ready",
    tone: "WAIT",
    summary: "Agents can find your products but often lack the detail to recommend them over a rival's.",
  },
  LOW: {
    label: "Hard for agents to use",
    tone: "AVOID",
    summary: "Most of your catalog is missing what AI shopping agents need to match and cite it.",
  },
};

export const readinessBand = (score: number): ReadinessBand => (score >= 75 ? "READY" : score >= 50 ? "PARTIAL" : "LOW");

export interface CheckCoverage {
  id: ReadinessCheckId;
  label: string;
  weight: number;
  /** Products with full credit. */
  passed: number;
  /** Products with half credit. */
  partial: number;
  total: number;
  /** Average credit, 0 to 1. */
  credit: number;
}

export interface Fix {
  id: ReadinessCheckId | StoreCheckId;
  label: string;
  detail: string;
  /** Readiness points this fix would add. */
  points: number;
}

export interface WeakProduct {
  id: string;
  title: string;
  score: number;
  missing: string[];
}

export interface AreaResult {
  id: AutomationAreaId;
  label: string;
  handles: string;
  score: number;
  level: FitLevel;
  reasons: string[];
}

export interface AgenticFitReport {
  auditedAt: string;
  shopName: string;
  catalog: {
    checked: number;
    activeProducts: number | null;
    ordersPerDay: number | null;
    ordersScanned: number;
    orderWindowDays: number;
  };
  readiness: {
    score: number;
    band: ReadinessBand;
    productScore: number;
    /** Null when store policies couldn't be read; readiness is then products only. */
    storeScore: number | null;
    coverage: CheckCoverage[];
    store: { id: StoreCheckId; label: string; passed: boolean | null }[];
    fixes: Fix[];
    weakest: WeakProduct[];
  };
  automation: {
    score: number;
    areas: AreaResult[];
  };
}

const plural = (n: number, word: string) => `${n.toLocaleString("en-US")} ${word}${n === 1 ? "" : "s"}`;
const pct = (share: number) => `${Math.round(share * 100)}%`;

export function scoreAgenticFit(facts: CatalogFacts, now = new Date()): AgenticFitReport {
  const { products } = facts;
  const total = products.length;

  // ---- Readiness: products ----
  const credits = products.map((p) => READINESS_CHECKS.map((c) => creditFor(c.id, p)));
  const coverage: CheckCoverage[] = READINESS_CHECKS.map((c, i) => {
    const col = credits.map((row) => row[i]);
    return {
      id: c.id,
      label: c.label,
      weight: c.weight,
      passed: col.filter((x) => x === 1).length,
      partial: col.filter((x) => x === 0.5).length,
      total,
      credit: total ? col.reduce<number>((a, b) => a + b, 0) / total : 0,
    };
  });
  const prodScore = coverage.reduce((sum, c) => sum + c.weight * c.credit, 0);

  // ---- Readiness: store ----
  const storeChecks = facts.store.checks;
  const store = STORE_CHECKS.map((s) => ({ id: s.id, label: s.label, passed: storeChecks ? storeChecks[s.id] : null }));
  const storeScore = storeChecks ? (store.filter((s) => s.passed).length / STORE_CHECKS.length) * 100 : null;

  const readinessScore = storeScore === null ? prodScore : PRODUCT_SHARE * prodScore + (1 - PRODUCT_SHARE) * storeScore;
  const productWeight = storeScore === null ? 1 : PRODUCT_SHARE;

  // ---- Fixes, ranked by points recovered ----
  const productFixes: Fix[] = READINESS_CHECKS.map((c, i) => {
    const cov = coverage[i];
    const lacking = cov.total - cov.passed;
    return {
      id: c.id,
      label: c.fix,
      detail: `${plural(lacking, "product")} of ${cov.total} ${lacking === 1 ? "falls" : "fall"} short. ${c.why}`,
      points: c.weight * (1 - cov.credit) * productWeight,
    };
  });
  const storeFixes: Fix[] = storeChecks
    ? STORE_CHECKS.filter((s) => !storeChecks[s.id]).map((s) => ({
        id: s.id,
        label: s.fix,
        detail: `${STORE_CHECKS.find((x) => x.id === s.id)!.label} is missing.`,
        points: ((1 - PRODUCT_SHARE) * 100) / STORE_CHECKS.length,
      }))
    : [];
  const fixes = [...productFixes, ...storeFixes]
    .filter((f) => f.points >= 0.5)
    .sort((a, b) => b.points - a.points)
    .slice(0, 6)
    .map((f) => ({ ...f, points: Math.round(f.points) }));

  // ---- Weakest products ----
  const weakest: WeakProduct[] = products
    .map((p, i) => ({
      id: p.id,
      title: p.title,
      score: Math.round(productScore(p)),
      missing: READINESS_CHECKS.filter((_, j) => credits[i][j] < 1).map((c) => c.label),
    }))
    .filter((p) => p.score < 100)
    .sort((a, b) => a.score - b.score)
    .slice(0, 5);

  // ---- Automation fit ----
  const share = (id: ReadinessCheckId) => coverage.find((c) => c.id === id)?.credit ?? 0;
  const { perDay } = facts.orders;
  const catalogSize = facts.activeProducts ?? total;
  const volume = perDay === null ? 0 : logScale(perDay, ORDERS_PER_DAY_FULL);
  const scale = logScale(catalogSize, PRODUCTS_FULL);
  const variantsPerProduct = total ? products.reduce((n, p) => n + p.variants.length, 0) / total : 0;
  const variety = clamp(((variantsPerProduct - 1) / 4) * 100);
  const skuShare = total ? products.filter((p) => p.variants.length > 0 && p.variants.every((v) => textLength(v.sku) > 0)).length / total : 0;
  const policyShare = storeScore === null ? 0.5 : storeScore / 100;

  const volumeReason =
    perDay === null
      ? "Order history couldn't be read, so volume counts as zero."
      : perDay < 1
        ? `About ${plural(Math.round(perDay * 30), "order")} a month: light load for an agent to take over.`
        : `About ${plural(Math.round(perDay), "order")} a day over the last ${facts.orders.windowDays} days.`;

  const knowledge = clamp(100 * (0.4 * share("description") + 0.2 * share("faq") + 0.4 * policyShare));
  const gap = clamp((100 - prodScore) * 2);

  const raw: Record<AutomationAreaId, { score: number; reasons: string[] }> = {
    support: {
      score: 0.5 * knowledge + 0.5 * volume,
      reasons: [
        knowledge >= 65
          ? "Your descriptions, FAQs and policies give an agent enough to answer most questions."
          : `An agent would have little to answer from: ${pct(share("description"))} description depth, ${pct(share("faq"))} FAQ coverage${storeScore === null ? "" : `, ${Math.round(policyShare * STORE_CHECKS.length)} of ${STORE_CHECKS.length} store policies`}.`,
        volumeReason,
      ],
    },
    catalog: {
      score: 0.6 * gap + 0.4 * scale,
      reasons: [
        gap >= 50
          ? `Products average ${Math.round(prodScore)} of 100 on readiness, so there's a lot of content to fill in.`
          : `Products already average ${Math.round(prodScore)} of 100 on readiness: less for an agent to write.`,
        `${plural(catalogSize, "active product")}${catalogSize >= 100 ? ": too many to keep up to date by hand." : "."}`,
      ],
    },
    merchandising: {
      score: 0.5 * volume + 0.3 * scale + 0.2 * variety,
      reasons: [
        volumeReason,
        `${plural(catalogSize, "active product")} with ${variantsPerProduct.toFixed(1)} variants each on average.`,
      ],
    },
    orders: {
      score: 0.8 * volume + 0.2 * skuShare * 100,
      reasons: [volumeReason, `${pct(skuShare)} of products have a SKU on every variant, which agents use to track fulfillment.`],
    },
  };

  const areas: AreaResult[] = AUTOMATION_AREAS.map((a) => {
    const score = Math.round(raw[a.id].score);
    return { id: a.id, label: a.label, handles: a.handles, score, level: fitLevel(score), reasons: raw[a.id].reasons };
  });
  const automationScore = Math.round(areas.reduce((n, a) => n + a.score, 0) / areas.length);
  const score = Math.round(readinessScore);

  return {
    auditedAt: now.toISOString(),
    shopName: facts.shopName,
    catalog: {
      checked: total,
      activeProducts: facts.activeProducts,
      ordersPerDay: perDay,
      ordersScanned: facts.orders.scanned,
      orderWindowDays: facts.orders.windowDays,
    },
    readiness: {
      score,
      band: readinessBand(score),
      productScore: Math.round(prodScore),
      storeScore: storeScore === null ? null : Math.round(storeScore),
      coverage,
      store,
      fixes,
      weakest,
    },
    automation: { score: automationScore, areas: [...areas].sort((a, b) => b.score - a.score) },
  };
}
