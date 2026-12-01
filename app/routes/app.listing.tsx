/**
 * Resource route behind "Use in product": writes a report's buyer questions into
 * a Shopify draft product, as an FAQ in its description or in a metafield.
 *
 * POST
 *   productId  GID of an existing product, or empty to create a new draft
 *   target     "description" | "metafield"
 *   keyword    report keyword (title for a new draft)
 *   questions  JSON string[]
 *
 * Only draft products are edited, so nothing customers can see changes.
 */

import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import { faqHtml, faqText, withFaq } from "~/lib/listing";

export const FAQ_METAFIELD = { namespace: "market_oracle", key: "faq", type: "multi_line_text_field" } as const;

export type ListingResult =
  | { ok: true; productId: string; title: string; created: boolean }
  | { ok: false; message: string };

interface GqlUserError {
  field?: string[] | null;
  message: string;
}

const titleCase = (s: string) => s.replace(/\b\p{L}/gu, (c) => c.toUpperCase());

export const action = async ({ request }: ActionFunctionArgs): Promise<ListingResult> => {
  const { admin } = await authenticate.admin(request);
  const form = await request.formData();

  const target = form.get("target") === "metafield" ? "metafield" : "description";
  const keyword = String(form.get("keyword") ?? "").trim().slice(0, 200);
  const productId = String(form.get("productId") ?? "").trim();
  let questions: string[] = [];
  try {
    const parsed: unknown = JSON.parse(String(form.get("questions") ?? "[]"));
    if (Array.isArray(parsed)) {
      questions = parsed
        .filter((q): q is string => typeof q === "string")
        .map((q) => q.trim().slice(0, 300))
        .filter(Boolean)
        .slice(0, 20);
    }
  } catch {
    // fall through to the empty check
  }
  if (questions.length === 0) return { ok: false, message: "This report has no buyer questions to add." };

  const gql = async <T,>(query: string, variables: Record<string, unknown>): Promise<T> => {
    const res = await admin.graphql(query, { variables });
    const json = (await res.json()) as { data?: T; errors?: { message: string }[] };
    if (!json.data) throw new Error(json.errors?.[0]?.message ?? "Shopify returned no data.");
    return json.data;
  };
  const firstError = (errors: GqlUserError[]) => (errors.length ? errors[0].message : null);
  const metafield = { ...FAQ_METAFIELD, value: faqText(questions) };

  try {
    // ---- new draft product ----
    if (!productId) {
      const title = titleCase(keyword) || "New product";
      const data = await gql<{
        productCreate: { product: { id: string; title: string } | null; userErrors: GqlUserError[] };
      }>(
        `#graphql
        mutation CreateDraftWithListing($product: ProductCreateInput!) {
          productCreate(product: $product) {
            product { id title }
            userErrors { field message }
          }
        }`,
        {
          product: {
            title,
            status: "DRAFT",
            ...(target === "description" ? { descriptionHtml: faqHtml(questions) } : { metafields: [metafield] }),
          },
        },
      );
      const err = firstError(data.productCreate.userErrors);
      if (err || !data.productCreate.product) return { ok: false, message: err ?? "The draft couldn't be created." };
      return { ok: true, productId: data.productCreate.product.id, title: data.productCreate.product.title, created: true };
    }

    // ---- existing product: must be a draft ----
    if (!/^gid:\/\/shopify\/Product\/\d+$/.test(productId)) return { ok: false, message: "Choose a product." };
    const found = await gql<{
      product: { id: string; title: string; status: string; descriptionHtml: string } | null;
    }>(
      `#graphql
      query ListingTarget($id: ID!) {
        product(id: $id) { id title status descriptionHtml }
      }`,
      { id: productId },
    );
    const product = found.product;
    if (!product) return { ok: false, message: "That product no longer exists." };
    if (product.status !== "DRAFT") {
      return { ok: false, message: `“${product.title}” is not a draft. Only draft products can be edited from a report.` };
    }

    if (target === "description") {
      const data = await gql<{ productUpdate: { userErrors: GqlUserError[] } }>(
        `#graphql
        mutation UpdateListingDescription($product: ProductUpdateInput!) {
          productUpdate(product: $product) {
            product { id title }
            userErrors { field message }
          }
        }`,
        { product: { id: product.id, descriptionHtml: withFaq(product.descriptionHtml ?? "", questions) } },
      );
      const err = firstError(data.productUpdate.userErrors);
      if (err) return { ok: false, message: err };
    } else {
      const data = await gql<{ metafieldsSet: { userErrors: GqlUserError[] } }>(
        `#graphql
        mutation SetListingFaq($metafields: [MetafieldsSetInput!]!) {
          metafieldsSet(metafields: $metafields) {
            metafields { id }
            userErrors { field message }
          }
        }`,
        { metafields: [{ ...metafield, ownerId: product.id }] },
      );
      const err = firstError(data.metafieldsSet.userErrors);
      if (err) return { ok: false, message: err };
    }
    return { ok: true, productId: product.id, title: product.title, created: false };
  } catch (err) {
    console.error("Use in product failed:", err);
    return { ok: false, message: "Shopify didn't accept the change. Please try again." };
  }
};
