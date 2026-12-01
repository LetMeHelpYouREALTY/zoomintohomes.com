import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createElement } from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import CrawlIndex from "@/components/site/CrawlIndex";
import {
  crawlIndexLinks,
  discoveredNotIndexedPaths,
} from "@/content/crawl-index";
import { SITEMAP_LAST_MODIFIED, indexablePaths } from "@/lib/site-url";

describe("1 Dec 2026 discovered-not-indexed URLs", () => {
  it("lists the 19 URLs from the Search Console drilldown", () => {
    expect(discoveredNotIndexedPaths).toHaveLength(19);
    expect(new Set(discoveredNotIndexedPaths).size).toBe(19);
  });

  it("points every guide link at one of those URLs, once", () => {
    const hrefs = crawlIndexLinks.map((link) => link.href);
    expect(new Set(hrefs)).toEqual(new Set(discoveredNotIndexedPaths));
    expect(hrefs).toHaveLength(discoveredNotIndexedPaths.length);
    for (const link of crawlIndexLinks) {
      expect(link.label.trim().length).toBeGreaterThan(8);
    }
  });

  it("keeps every discovered URL in the XML sitemap", () => {
    const indexed = new Set<string>(indexablePaths);
    for (const path of discoveredNotIndexedPaths) {
      expect(indexed.has(path)).toBe(true);
    }
  });

  it("uses a fixed sitemap lastmod", () => {
    expect(SITEMAP_LAST_MODIFIED).toBe("2026-12-01T16:00:00.000Z");
    const sitemap = readFileSync(resolve("app/sitemap.ts"), "utf8");
    expect(sitemap).toContain("SITEMAP_LAST_MODIFIED");
    expect(sitemap).not.toContain("new Date()");
  });

  it("renders every discovered URL in the article and the crawl gaps in the footer", () => {
    const { unmount } = render(
      createElement(CrawlIndex, { placement: "article" }),
    );
    for (const path of discoveredNotIndexedPaths) {
      const link = document.querySelector(`a[href="${path}"]`);
      expect(link, path).not.toBeNull();
    }
    unmount();

    render(createElement(CrawlIndex, { placement: "footer" }));
    const footerGaps = [
      "/accessibility-features",
      "/clark-county-disabled-veteran-property-tax-exemption",
      "/examples/feature-sheet",
      "/glossary",
      "/henderson",
      "/referral-partners/one-pager",
      "/security-policy",
      "/summerlin",
      "/va-sha-grant-nevada",
    ];
    for (const path of footerGaps) {
      expect(document.querySelector(`a[href="${path}"]`), path).not.toBeNull();
    }
    expect(
      document.querySelector('a[href="/virtual-tour-process"]'),
    ).toBeNull();
    expect(
      screen.getByRole("navigation", { name: "Guides on this site" }),
    ).toBeInTheDocument();
  });
});
