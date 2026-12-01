import type { IndexablePath } from "@/lib/site-url";

/**
 * URLs in the 1 Dec 2026 Google Search Console drilldown
 * "Discovered - currently not indexed". Last-crawled was empty, so Google
 * has the URLs from the sitemap and has not fetched them.
 */
export const discoveredNotIndexedPaths = [
  "/accessibility-features",
  "/accessibility-statement",
  "/accessible-homes",
  "/aging-in-place",
  "/clark-county-disabled-veteran-property-tax-exemption",
  "/examples/feature-sheet",
  "/examples/walkthrough",
  "/glossary",
  "/henderson",
  "/privacy",
  "/referral-partners",
  "/referral-partners/one-pager",
  "/security-policy",
  "/summerlin",
  "/terms",
  "/va-sah-grant-nevada",
  "/va-sha-grant-nevada",
  "/virtual-tour-process",
  "/what-we-measure",
] as const satisfies readonly IndexablePath[];

export type DiscoveredNotIndexedPath =
  (typeof discoveredNotIndexedPaths)[number];

export type CrawlLink = {
  href: DiscoveredNotIndexedPath;
  label: string;
};

export type CrawlIndexGroup = {
  heading: string;
  links: readonly CrawlLink[];
};

/** Descriptive anchors for the pages Google has not crawled. */
export const crawlIndexGroups: readonly CrawlIndexGroup[] = [
  {
    heading: "Video tours and measurements",
    links: [
      {
        href: "/virtual-tour-process",
        label: "How video tours work in Las Vegas and Henderson",
      },
      {
        href: "/what-we-measure",
        label: "Door widths, step heights, and shower curbs we write down",
      },
      {
        href: "/accessibility-features",
        label: "Access features measured on a Zoom Into Homes tour",
      },
      {
        href: "/glossary",
        label: "Glossary of measured access features",
      },
      {
        href: "/examples/walkthrough",
        label: "Sample Las Vegas video walkthrough",
      },
      {
        href: "/examples/feature-sheet",
        label: "Sample written access checklist",
      },
    ],
  },
  {
    heading: "Las Vegas and Henderson",
    links: [
      {
        href: "/accessible-homes",
        label: "Measured-access homes in Las Vegas and Henderson",
      },
      {
        href: "/henderson",
        label: "Henderson homes with measured access features",
      },
      {
        href: "/summerlin",
        label: "Summerlin homes with measured access features",
      },
      {
        href: "/aging-in-place",
        label: "Aging-in-place home search in Las Vegas and Henderson",
      },
    ],
  },
  {
    heading: "VA housing grants and Clark County",
    links: [
      {
        href: "/va-sah-grant-nevada",
        label: "VA SAH grant sequenced with a Nevada home purchase",
      },
      {
        href: "/va-sha-grant-nevada",
        label: "VA SHA grant sequenced with a Nevada home purchase",
      },
      {
        href: "/clark-county-disabled-veteran-property-tax-exemption",
        label: "Clark County disabled-veteran property tax exemption tiers",
      },
    ],
  },
  {
    heading: "Hospitals and care teams",
    links: [
      {
        href: "/referral-partners",
        label: "Written handoff for hospitals and care teams",
      },
      {
        href: "/referral-partners/one-pager",
        label: "One-page handoff for care teams",
      },
    ],
  },
  {
    heading: "Policies",
    links: [
      {
        href: "/accessibility-statement",
        label: "Accessibility statement",
      },
      { href: "/privacy", label: "Privacy policy" },
      { href: "/terms", label: "Terms of use" },
      { href: "/security-policy", label: "Security policy" },
    ],
  },
];

export const crawlIndexLinks: readonly CrawlLink[] = crawlIndexGroups.flatMap(
  (group) => group.links,
);
