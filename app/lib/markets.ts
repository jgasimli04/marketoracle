/**
 * Markets the analysis pipeline supports. Shared by the search form, History
 * labels and the server-side default-market lookup.
 */

export const COUNTRIES = [
  { value: "us", label: "United States" },
  { value: "gb", label: "United Kingdom" },
  { value: "de", label: "Germany" },
  { value: "fr", label: "France" },
  { value: "ca", label: "Canada" },
  { value: "au", label: "Australia" },
] as const;

export const DEFAULT_COUNTRY = "us";

/** Lower-cased market code if supported, otherwise null. */
export function normalizeCountry(code: string | null | undefined): string | null {
  const c = code?.trim().toLowerCase();
  return c && COUNTRIES.some((m) => m.value === c) ? c : null;
}

export const countryLabel = (code: string) =>
  COUNTRIES.find((c) => c.value === code.toLowerCase())?.label ?? code.toUpperCase();
