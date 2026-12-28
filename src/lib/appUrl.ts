/**
 * Path-based cooperative resolution for the Member App.
 *
 * URLs follow the pattern:
 *   /<slug>/app/login
 *   /<slug>/app
 *   /<slug>/app/producoes
 *   ...
 *
 * Works the same in production, preview and local dev — no DNS / subdomain
 * configuration is needed. The slug is the first segment of the URL path.
 */

/** Apex domain used to build public absolute URLs (display only). */
export const APEX_DOMAIN = "agronexo.institutomeio.app.br";

/**
 * Top-level path segments that are NOT cooperative slugs. Keep in sync with
 * the routes declared in `src/App.tsx`.
 */
const RESERVED = new Set([
  "app",
  "auth",
  "admin",
  "api",
  "pnae",
  "gestor",
  
  "members",
  "production",
  "production-calendar",
  "production-planning",
  "contracts",
  "marketplace",
  "pnae-guidelines",
  "pnae-cooperativa",
  "mapa-oportunidades",
  "radar-pnae",
  "pnae-registration",
  "logistics",
  "delivery-points",
  "delivery-routes",
  "delivery-routes-out",
  "drivers",
  "vehicles",
  "stock",
  "cashflow",
  "stores",
  "monitoring",
  "settings",
  "whatsapp",
  "vendas",
  "documentos-cooperativa",
  "www",
  "public",
  "static",
  "assets",
]);

export function normalizeSlug(raw: string): string | null {
  const s = raw.trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/.test(s)) return null;
  if (RESERVED.has(s)) return null;
  return s;
}

/** True if `segment` is a known reserved top-level route. */
export function isReservedSegment(segment: string): boolean {
  return RESERVED.has(segment.toLowerCase());
}

/**
 * Returns the cooperative slug for the current request, or null if none.
 * The slug is the first path segment when it is not a reserved route.
 */
export function getSlugFromLocation(loc: Location = window.location): string | null {
  const parts = loc.pathname.split("/").filter(Boolean);
  if (parts.length === 0) return null;
  const first = parts[0].toLowerCase();
  if (RESERVED.has(first)) return null;
  return normalizeSlug(first);
}

/** Build an absolute URL to the member app for a given cooperative + suffix. */
export function buildAppUrl(slug: string, suffix = "/app", origin?: string): string {
  const base = origin ?? (typeof window !== "undefined" ? window.location.origin : `https://${APEX_DOMAIN}`);
  const path = suffix.startsWith("/") ? suffix : `/${suffix}`;
  return `${base}/${slug}${path}`;
}

/** Build the public production URL for the cooperative app (display). */
export function buildPublicAppUrl(slug: string, suffix = "/app/login"): string {
  return buildAppUrl(slug, suffix, `https://${APEX_DOMAIN}`);
}

/** Build an absolute URL to the client portal (PNAE/PAA) for a cooperative. */
export function buildClientUrl(slug: string, suffix = "/cliente/login", origin?: string): string {
  const base = origin ?? (typeof window !== "undefined" ? window.location.origin : `https://${APEX_DOMAIN}`);
  const path = suffix.startsWith("/") ? suffix : `/${suffix}`;
  return `${base}/${slug}${path}`;
}

/** Build the public production URL for the client portal (display / sharing). */
export function buildPublicClientUrl(slug: string, suffix = "/cliente/login"): string {
  return buildClientUrl(slug, suffix, `https://${APEX_DOMAIN}`);
}
