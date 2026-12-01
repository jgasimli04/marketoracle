/**
 * Resource route: a saved report as a PDF download.
 * Fetched from the embedded app with App Bridge's authenticated fetch.
 */

import type { LoaderFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import { getAnalysis } from "../services/history.server";
import { renderReportPdf } from "../services/pdfReport.server";
import { reportFileStem } from "~/lib/listing";

export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const saved = await getAnalysis(session.shop, params.id ?? "");
  if (!saved) throw new Response("Report not found", { status: 404 });

  const pdf = await renderReportPdf(saved.analysis, { savedAt: saved.createdAt });
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${reportFileStem(saved.analysis)}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
};
