/**
 * Clipboard and file-download helpers that work inside the embedded admin iframe.
 */

/** Copies text, falling back to a hidden textarea where the async clipboard API is blocked. */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Permission denied in this frame: try the fallback below.
  }
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.setAttribute("readonly", "");
  ta.style.position = "fixed";
  ta.style.opacity = "0";
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  ta.remove();
  return ok;
}

/** Saves a Blob as a file. */
export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Shows an App Bridge toast when running inside the admin; no-op elsewhere. */
export function toast(message: string, opts: { isError?: boolean } = {}) {
  const sb = (globalThis as { shopify?: { toast?: { show: (m: string, o?: object) => void } } }).shopify;
  sb?.toast?.show(message, { isError: opts.isError });
}
