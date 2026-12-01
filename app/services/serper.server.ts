/** Read per call, so a restarted or reloaded server always uses the current key. */
function apiKey(): string {
  const key = process.env.SERPER_API_KEY?.trim();
  if (!key) throw new Error("SERPER_API_KEY is not set: add it to .env and restart `shopify app dev`");
  return key;
}

async function serper(endpoint: "search" | "shopping", body: Record<string, unknown>) {
  const response = await fetch(`https://google.serper.dev/${endpoint}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-API-KEY": apiKey(),
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const hint =
      response.status === 401 || response.status === 403
        ? " (key rejected: check SERPER_API_KEY)"
        : response.status === 400 || response.status === 429
          ? " (out of credits or rate limited)"
          : "";
    throw new Error(`Serper ${endpoint} failed: ${response.status}${hint}`);
  }

  return response.json();
}

export function searchGoogle(keyword: string, country: string) {
  return serper("search", { q: keyword, gl: country });
}

export function searchShopping(keyword: string, country: string) {
  return serper("shopping", { q: keyword, gl: country, num: 40 });
}
