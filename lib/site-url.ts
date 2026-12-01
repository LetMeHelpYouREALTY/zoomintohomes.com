/**
 * Canonical public origin for sitemap, robots, metadataBase, and Open Graph.
 * Live DNS: apex 308 → https://www.zoomintohomes.com (Vercel, Aug 2026).
 */
export const SITE_ORIGIN = "https://www.zoomintohomes.com" as const;

export const SITE_HOST = "www.zoomintohomes.com" as const;

export const indexablePaths = [
  "/",
  "/virtual-tour-process",
  "/what-we-measure",
  "/accessible-homes",
  "/glossary",
  "/henderson",
  "/summerlin",
  "/va-sah-grant-nevada",
  "/va-sha-grant-nevada",
  "/clark-county-disabled-veteran-property-tax-exemption",
  "/aging-in-place",
  "/referral-partners",
  "/referral-partners/one-pager",
  "/examples/feature-sheet",
  "/examples/walkthrough",
  "/about",
  "/contact",
  "/accessibility-statement",
  "/privacy",
  "/terms",
  "/accessibility-features",
  "/security-policy",
] as const;

export type IndexablePath = (typeof indexablePaths)[number];

/**
 * Sitemap lastmod. Bump only when indexable page content or internal links change.
 * A fresh Date() on every request makes lastmod untrustworthy, so Google ignores it.
 * 1 Dec 2026: in-content links added for the GSC "Discovered - currently not indexed" set.
 */
export const SITEMAP_LAST_MODIFIED = "2026-12-01T16:00:00.000Z";

export function absoluteUrl(path: string = "/"): string {
  if (path === "/" || path === "") {
    return SITE_ORIGIN;
  }
  return `${SITE_ORIGIN}${path.startsWith("/") ? path : `/${path}`}`;
}
