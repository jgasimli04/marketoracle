/**
 * Resource route: turn a saved report's read-only share link on or off.
 * POST intent=create | revoke → { ok, url }
 */

import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import { setShared, shareUrl } from "../services/history.server";

export type ShareState = { ok: boolean; url: string | null; message?: string };

export const action = async ({ request, params }: ActionFunctionArgs): Promise<ShareState> => {
  const { session } = await authenticate.admin(request);
  const form = await request.formData();
  const on = form.get("intent") === "create";
  const { found, token } = await setShared(session.shop, params.id ?? "", on);
  if (!found) return { ok: false, url: null, message: "This report wasn't found." };
  return { ok: true, url: token ? shareUrl(request, token) : null };
};
