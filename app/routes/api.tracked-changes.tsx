/**
 * GET /api/tracked-changes → TrackedChanges for the current shop.
 *
 * Called from the "Tracked niches" admin block extension, which sends the
 * session token as a Bearer header from another origin, hence the CORS wrapper.
 */

import type { LoaderFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import { trackedChanges } from "../services/watchlist.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session, cors } = await authenticate.admin(request);
  return cors(Response.json(await trackedChanges(session.shop)));
};

// The Authorization header makes browsers send an OPTIONS preflight first. React Router
// routes non-GET requests to `action`; authenticate.admin answers the preflight itself.
export const action = loader;
