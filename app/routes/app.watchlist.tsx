/**
 * Resource route behind the "Track keyword" button on reports.
 * GET  ?keyword=&country=          → { watchedId }
 * POST intent=add, keyword, country → { ok, watchedId }
 * POST intent=remove, id            → { ok, watchedId: null }
 */

import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import { addWatched, findWatched, removeWatched } from "../services/watchlist.server";

export type WatchState = { ok: boolean; watchedId: string | null; message?: string };

export const loader = async ({ request }: LoaderFunctionArgs): Promise<WatchState> => {
  const { session } = await authenticate.admin(request);
  const url = new URL(request.url);
  const row = await findWatched(session.shop, url.searchParams.get("keyword") ?? "", url.searchParams.get("country") ?? "");
  return { ok: true, watchedId: row?.id ?? null };
};

export const action = async ({ request }: ActionFunctionArgs): Promise<WatchState> => {
  const { session } = await authenticate.admin(request);
  const form = await request.formData();
  const intent = form.get("intent");

  if (intent === "add") {
    const res = await addWatched(session.shop, String(form.get("keyword") ?? ""), String(form.get("country") ?? ""));
    return res.ok ? { ok: true, watchedId: res.id } : { ok: false, watchedId: null, message: res.message };
  }
  if (intent === "remove") {
    await removeWatched(session.shop, String(form.get("id") ?? ""));
    return { ok: true, watchedId: null };
  }
  return { ok: false, watchedId: null, message: "Unknown action." };
};
