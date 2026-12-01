/**
 * GET /app/history/export?q=&action=&country= → CSV of every saved report matching
 * the History filters. Used by the History title bar's Export action and Settings → Data.
 * Fetched with fetch() inside the admin, so App Bridge adds the session token.
 */

import type { LoaderFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import { listAnalysesForExport } from "../services/history.server";
import type { Verdict } from "../services/history.server";
import { normalizeCountry } from "~/lib/markets";

const VERDICTS: Verdict[] = ["ENTER", "WAIT", "AVOID"];

/** Quotes a CSV field when needed and defuses spreadsheet formulas. */
function cell(value: string | number | null): string {
  if (value === null) return "";
  let s = String(value);
  if (/^[=+\-@]/.test(s) && typeof value === "string") s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const url = new URL(request.url);
  const q = url.searchParams.get("q")?.trim() || undefined;
  const actionParam = url.searchParams.get("action")?.toUpperCase();
  const action = VERDICTS.includes(actionParam as Verdict) ? (actionParam as Verdict) : undefined;
  const country = normalizeCountry(url.searchParams.get("country")) ?? undefined;

  const rows = await listAnalysesForExport(session.shop, { q, action, country });
  const header = ["Keyword", "Market", "Signal", "Risk", "Overall score", "Avg price", "Currency", "Analyzed (UTC)"];
  const lines = rows.map((r) =>
    [
      r.keyword,
      r.country.toUpperCase(),
      r.action,
      r.riskLevel,
      Math.round(r.overallScore),
      r.avgPrice !== null ? Number(r.avgPrice.toFixed(2)) : null,
      r.currency,
      r.createdAt.toISOString().replace("T", " ").slice(0, 16),
    ]
      .map(cell)
      .join(","),
  );

  // BOM so Excel reads the file as UTF-8.
  const body = `﻿${[header.join(","), ...lines].join("\r\n")}\r\n`;
  const day = new Date().toISOString().slice(0, 10);
  return new Response(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="marketoracle-history-${day}.csv"`,
      "Cache-Control": "no-store",
    },
  });
};
