import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { pageImages } from "@/content/page-images";
import { pageSeoEnhance } from "@/content/seo-enhance";
import { homeCopy, contactCopy } from "@/content/pages";
import { pageHeroByPath } from "@/content/page-heroes";
import { crawlIndexLinks, discoveredNotIndexedPaths } from "@/content/crawl-index";
import { pageMeta, siteIdentity } from "@/content/site";
import {
  buyerSellerJargonHits,
  removedStatementHits,
} from "@/lib/buyer-seller-language";
import { checkCopy } from "@/lib/fair-housing";
import {
  PAGE_IMAGE_HEIGHT,
  PAGE_IMAGE_WIDTH,
} from "@/lib/images";
import { isLeftoverSocialUrl } from "@/content/platform-profiles";
import { buildOrganizationSchemas } from "@/lib/schema";
import {
  indexablePaths,
  SITEMAP_LAST_MODIFIED,
  SITE_HOST,
  SITE_ORIGIN,
} from "@/lib/site-url";

export type AuditFinding = {
  severity: "error" | "warning";
  area:
    | "slang"
    | "plain-language"
    | "images"
    | "seo"
    | "schema"
    | "performance";
  message: string;
};

/** Industry jargon buyers and sellers should not see in Zoom core UI. */
export const REALTOR_SLANG: string[] = [
  "realscout",
  "follow up boss",
  "referral partner",
  "feature sheet",
  "virtual-first",
  " idx",
  "idx ",
  " mls",
  "mls ",
  "mls,",
  "mls.",
  "reso ",
  "calendly",
];

const CORE_SCAN_ROOTS = [
  "content",
  "components/site",
  "app/page.tsx",
  "app/layout.tsx",
  "app/about",
  "app/contact",
  "app/virtual-tour-process",
  "app/what-we-measure",
  "app/accessible-homes",
  "app/glossary",
  "app/henderson",
  "app/summerlin",
  "app/va-sah-grant-nevada",
  "app/va-sha-grant-nevada",
  "app/clark-county-disabled-veteran-property-tax-exemption",
  "app/aging-in-place",
  "app/referral-partners",
  "app/accessibility-statement",
  "app/accessibility-features",
  "app/privacy",
  "app/terms",
  "app/examples",
  "app/how-it-works",
  "app/veterans",
] as const;

const SLANG_ALLOWLIST = [
  "content/widgets.ts",
  "content/reso-features.ts",
  "components/site/RealScoutCarousel.tsx",
  "components/site/RealScoutScript.tsx",
  "components/site/loadRealScout.ts",
  "components/site/AfterHeroWidgets.tsx",
  "components/site/CalendlyInlineSection.tsx",
  "components/site/SiteCalendly.tsx",
  "components/site/TourHero.tsx",
  "components/site/PageHero.tsx",
  "components/site/RoutePageHero.tsx",
];

/** Statute tables and measurement citations buyers can look up on purpose. */
const PLAIN_LANGUAGE_ALLOWLIST = [
  ...SLANG_ALLOWLIST,
  "content/exemptions.ts",
  "content/features.ts",
  "app/clark-county-disabled-veteran-property-tax-exemption",
];

const PUBLIC_PAGES = join(process.cwd(), "public/images/pages");
const MAX_PAGE_IMAGE_BYTES = 220_000;

function walkFiles(target: string, files: string[]): void {
  const abs = join(process.cwd(), target);
  if (!existsSync(abs)) return;
  const stat = statSync(abs);
  if (stat.isFile()) {
    files.push(abs);
    return;
  }
  for (const entry of readdirSync(abs)) {
    const next = join(abs, entry);
    const nextStat = statSync(next);
    if (nextStat.isDirectory()) {
      walkFiles(relative(process.cwd(), next), files);
      continue;
    }
    if (/\.(ts|tsx)$/.test(entry)) files.push(next);
  }
}

export function jpegDimensions(buffer: Buffer): { width: number; height: number } {
  let offset = 2;
  while (offset + 9 < buffer.length) {
    if (buffer[offset] !== 0xff) {
      throw new Error("Invalid JPEG marker");
    }
    const marker = buffer[offset + 1];
    if (marker === 0xd8 || marker === 0xd9) {
      offset += 2;
      continue;
    }
    const length = buffer.readUInt16BE(offset + 2);
    if (marker >= 0xc0 && marker <= 0xc3) {
      return {
        height: buffer.readUInt16BE(offset + 5),
        width: buffer.readUInt16BE(offset + 7),
      };
    }
    offset += 2 + length;
  }
  throw new Error("JPEG size not found");
}

function quotedStrings(source: string): string[] {
  const values: string[] = [];
  const pattern = /(["'`])(?:\\.|(?!\1)[^\\])*?\1/g;
  let match: RegExpExecArray | null = pattern.exec(source);
  while (match) {
    values.push(match[0].slice(1, -1));
    match = pattern.exec(source);
  }
  return values;
}

function isIgnoredQuotedValue(value: string): boolean {
  if (/^https?:\/\//i.test(value)) return true;
  if (value.startsWith("@/")) return true;
  if (/^[a-z0-9-]*(realscout|calendly)[a-z0-9-]*$/i.test(value)) return true;
  if (/^[a-z0-9_-]+$/.test(value)) return true;
  return false;
}

function slangHits(text: string): string[] {
  const lower = ` ${text.toLowerCase()} `;
  return REALTOR_SLANG.filter((phrase) => lower.includes(phrase));
}

export function auditRealtorSlang(): AuditFinding[] {
  const findings: AuditFinding[] = [];
  const files: string[] = [];
  for (const root of CORE_SCAN_ROOTS) walkFiles(root, files);

  for (const file of files) {
    const rel = relative(process.cwd(), file).replaceAll("\\", "/");
    if (SLANG_ALLOWLIST.includes(rel)) continue;
    const source = readFileSync(file, "utf8");
    for (const value of quotedStrings(source)) {
      if (isIgnoredQuotedValue(value)) continue;
      const hits = slangHits(value);
      if (hits.length > 0) {
        findings.push({
          severity: "error",
          area: "slang",
          message: `${rel}: ${hits.join(", ")} → ${value.slice(0, 140)}`,
        });
      }
    }
  }

  return findings;
}

export function auditBuyerSellerLanguage(): AuditFinding[] {
  const findings: AuditFinding[] = [];
  const files: string[] = [];
  for (const root of CORE_SCAN_ROOTS) walkFiles(root, files);

  for (const file of files) {
    const rel = relative(process.cwd(), file).replaceAll("\\", "/");
    if (
      PLAIN_LANGUAGE_ALLOWLIST.some(
        (allowed) => rel === allowed || rel.startsWith(`${allowed}/`),
      )
    ) {
      continue;
    }
    const source = readFileSync(file, "utf8");
    for (const statement of removedStatementHits(source)) {
      findings.push({
        severity: "error",
        area: "plain-language",
        message: `${rel}: removed statement is still on the site → ${statement}`,
      });
    }
    for (const value of quotedStrings(source)) {
      if (isIgnoredQuotedValue(value)) continue;
      const hits = buyerSellerJargonHits(value);
      if (hits.length > 0) {
        findings.push({
          severity: "error",
          area: "plain-language",
          message: `${rel}: ${hits.join(", ")} → ${value.slice(0, 140)}`,
        });
      }
    }
  }

  return findings;
}

export function auditImages(): AuditFinding[] {
  const findings: AuditFinding[] = [];

  for (const [route, set] of Object.entries(pageImages)) {
    const images = [set.hero, ...set.supporting];
    if (set.supporting.length !== 6) {
      findings.push({
        severity: "error",
        area: "images",
        message: `${route}: expected 6 supporting images, got ${set.supporting.length}`,
      });
    }
    for (const image of images) {
      if (image.width !== PAGE_IMAGE_WIDTH || image.height !== PAGE_IMAGE_HEIGHT) {
        findings.push({
          severity: "error",
          area: "images",
          message: `${image.src}: declared ${image.width}x${image.height}, expected ${PAGE_IMAGE_WIDTH}x${PAGE_IMAGE_HEIGHT}`,
        });
      }
      if (!image.alt.trim() || image.alt.length < 24) {
        findings.push({
          severity: "error",
          area: "images",
          message: `${image.src}: alt is too short for image SEO`,
        });
      }
      const fhHits = checkCopy(image.alt);
      if (fhHits.length > 0) {
        findings.push({
          severity: "error",
          area: "images",
          message: `${image.src}: Fair Housing phrase in alt (${fhHits.join(", ")})`,
        });
      }
      const diskPath = join(process.cwd(), "public", image.src.replace(/^\//, ""));
      if (!existsSync(diskPath)) {
        findings.push({
          severity: "error",
          area: "images",
          message: `${image.src}: file missing`,
        });
        continue;
      }
      const buffer = readFileSync(diskPath);
      if (buffer.byteLength > MAX_PAGE_IMAGE_BYTES) {
        findings.push({
          severity: "error",
          area: "images",
          message: `${image.src}: ${buffer.byteLength} bytes exceeds ${MAX_PAGE_IMAGE_BYTES}`,
        });
      }
      try {
        const size = jpegDimensions(buffer);
        if (size.width !== PAGE_IMAGE_WIDTH || size.height !== PAGE_IMAGE_HEIGHT) {
          findings.push({
            severity: "error",
            area: "images",
            message: `${image.src}: file is ${size.width}x${size.height}, expected ${PAGE_IMAGE_WIDTH}x${PAGE_IMAGE_HEIGHT}`,
          });
        }
      } catch (error) {
        findings.push({
          severity: "error",
          area: "images",
          message: `${image.src}: ${error instanceof Error ? error.message : "unreadable JPEG"}`,
        });
      }
    }
  }

  if (existsSync(PUBLIC_PAGES)) {
    for (const page of readdirSync(PUBLIC_PAGES)) {
      const dir = join(PUBLIC_PAGES, page);
      if (!statSync(dir).isDirectory()) continue;
      for (const file of readdirSync(dir)) {
        if (!file.endsWith(".jpg")) continue;
        const full = join(dir, file);
        const buffer = readFileSync(full);
        const size = jpegDimensions(buffer);
        if (size.width !== PAGE_IMAGE_WIDTH || size.height !== PAGE_IMAGE_HEIGHT) {
          findings.push({
            severity: "error",
            area: "images",
            message: `orphan size ${relative(process.cwd(), full)} is ${size.width}x${size.height}`,
          });
        }
      }
    }
  }

  return findings;
}

export function auditSeoAndSchema(): AuditFinding[] {
  const findings: AuditFinding[] = [];

  if (SITE_ORIGIN !== "https://www.zoomintohomes.com") {
    findings.push({
      severity: "error",
      area: "seo",
      message: `SITE_ORIGIN is ${SITE_ORIGIN}, expected https://www.zoomintohomes.com`,
    });
  }
  if (SITE_HOST !== "www.zoomintohomes.com") {
    findings.push({
      severity: "error",
      area: "seo",
      message: `SITE_HOST is ${SITE_HOST}`,
    });
  }
  if (indexablePaths.length !== 22) {
    findings.push({
      severity: "error",
      area: "seo",
      message: `sitemap has ${indexablePaths.length} paths, expected 22`,
    });
  }
  if (Number.isNaN(Date.parse(SITEMAP_LAST_MODIFIED))) {
    findings.push({
      severity: "error",
      area: "seo",
      message: `sitemap lastmod is not a date: ${SITEMAP_LAST_MODIFIED}`,
    });
  }
  const sitemapSource = readFileSync(join(process.cwd(), "app/sitemap.ts"), "utf8");
  if (!sitemapSource.includes("SITEMAP_LAST_MODIFIED") || /new Date\(\)/.test(sitemapSource)) {
    findings.push({
      severity: "error",
      area: "seo",
      message: "sitemap lastmod must use SITEMAP_LAST_MODIFIED, not new Date()",
    });
  }
  const indexed = new Set<string>(indexablePaths);
  const linked = new Set(crawlIndexLinks.map((link) => link.href));
  if (linked.size !== discoveredNotIndexedPaths.length) {
    findings.push({
      severity: "error",
      area: "seo",
      message: `guide index has ${linked.size} URLs, expected ${discoveredNotIndexedPaths.length}`,
    });
  }
  for (const path of discoveredNotIndexedPaths) {
    if (!indexed.has(path) || !linked.has(path)) {
      findings.push({
        severity: "error",
        area: "seo",
        message: `${path} is in the 1 Dec 2026 discovered-not-indexed set but missing from the sitemap or guide index`,
      });
    }
  }
  for (const file of [
    "app/page.tsx",
    "app/about/page.tsx",
    "app/contact/page.tsx",
    "components/site/SiteFooter.tsx",
  ]) {
    const source = readFileSync(join(process.cwd(), file), "utf8");
    if (!source.includes("<CrawlIndex")) {
      findings.push({
        severity: "error",
        area: "seo",
        message: `${file} must render CrawlIndex so Google can reach uncrawled guides from pages it already fetches`,
      });
    }
  }
  if (!siteIdentity.phoneDisplay.includes("500-1955")) {
    findings.push({
      severity: "error",
      area: "seo",
      message: `CTA phone is ${siteIdentity.phoneDisplay}, expected (702) 500-1955`,
    });
  }
  if (homeCopy.explanation.split(/\s+/).length < 28) {
    findings.push({
      severity: "error",
      area: "seo",
      message: "Homepage service explanation next to the hero is too short",
    });
  }
  if (homeCopy.servicePoints.length < 3) {
    findings.push({
      severity: "error",
      area: "seo",
      message: "Homepage hero needs at least 3 service points",
    });
  }
  if (!/las vegas/i.test(contactCopy.h1)) {
    findings.push({
      severity: "error",
      area: "seo",
      message: "Contact H1 must name Las Vegas",
    });
  }
  if (/form/i.test(`${contactCopy.h1} ${contactCopy.lede}`)) {
    findings.push({
      severity: "error",
      area: "seo",
      message: "Contact hero still tells people to use a form",
    });
  }
  const contactPage = readFileSync(
    join(process.cwd(), "app/contact/page.tsx"),
    "utf8",
  );
  if (contactPage.includes("ConsultationForm")) {
    findings.push({
      severity: "error",
      area: "seo",
      message: "Contact page still renders a lead form instead of the scheduler",
    });
  }

  const pageHeroSource = readFileSync(
    join(process.cwd(), "components/site/PageHero.tsx"),
    "utf8",
  );
  if (!pageHeroSource.includes("tour-hero-explanation")) {
    findings.push({
      severity: "error",
      area: "seo",
      message: "PageHero must put a service explanation beside the photo",
    });
  }

  for (const [path, spec] of Object.entries(pageHeroByPath)) {
    if (spec.explanation.split(/\s+/).length < 20) {
      findings.push({
        severity: "error",
        area: "seo",
        message: `${path}: split-hero explanation is too short`,
      });
    }
    if (spec.servicePoints.length < 3) {
      findings.push({
        severity: "error",
        area: "seo",
        message: `${path}: split hero needs at least 3 service points`,
      });
    }
  }

  const appPages: string[] = [];
  walkFiles("app", appPages);
  for (const file of appPages.filter((item) => item.endsWith("/page.tsx"))) {
    const rel = relative(process.cwd(), file);
    const source = readFileSync(file, "utf8");
    const hasSplit =
      source.includes("TourHero") ||
      source.includes("PageHero") ||
      source.includes("RoutePageHero");
    if (!hasSplit) {
      findings.push({
        severity: "error",
        area: "seo",
        message: `${rel} is missing the split photo-and-explanation hero`,
      });
    }
  }

  const schemas = buildOrganizationSchemas();
  const types = schemas.map((item) => String(item["@type"]));
  for (const required of ["RealEstateAgent", "Organization", "WebSite", "ImageObject"]) {
    if (!types.includes(required)) {
      findings.push({
        severity: "error",
        area: "schema",
        message: `missing ${required} in buildOrganizationSchemas()`,
      });
    }
  }
  const org = schemas.find((item) => item["@type"] === "Organization");
  const alt = org?.alternateName;
  if (!Array.isArray(alt) || !alt.includes("Zoom into Homes")) {
    findings.push({
      severity: "error",
      area: "schema",
      message: "Organization schema must list Zoom into Homes as alternateName",
    });
  }
  for (const node of schemas) {
    const sameAs = node.sameAs;
    if (sameAs === undefined) continue;
    const list = Array.isArray(sameAs) ? sameAs : [sameAs];
    for (const url of list) {
      if (typeof url === "string" && isLeftoverSocialUrl(url)) {
        findings.push({
          severity: "error",
          area: "schema",
          message: `first-party ${String(node["@type"])} sameAs must not use leftover social ${url}`,
        });
      }
    }
  }
  const orgAddress = org?.address as Record<string, unknown> | undefined;
  if (orgAddress?.["@type"] !== "PostalAddress" || orgAddress.streetAddress !== "320 Junco") {
    findings.push({
      severity: "error",
      area: "schema",
      message: "Organization schema must include the published Irvine planning-office PostalAddress",
    });
  }
  const processPage = readFileSync(
    join(process.cwd(), "app/virtual-tour-process/page.tsx"),
    "utf8",
  );
  if (!processPage.includes("buildVirtualTourHowTo")) {
    findings.push({
      severity: "error",
      area: "schema",
      message: "/virtual-tour-process must emit HowTo JSON-LD that matches the six visible steps",
    });
  }
  const llmsPath = join(process.cwd(), "public/llms.txt");
  if (!existsSync(llmsPath)) {
    findings.push({
      severity: "error",
      area: "seo",
      message: "public/llms.txt is missing (retrieval URL map for non-Google AI crawlers)",
    });
  } else {
    const llms = readFileSync(llmsPath, "utf8");
    if (!llms.includes("# Zoom Into Homes") || !llms.includes("/virtual-tour-process")) {
      findings.push({
        severity: "error",
        area: "seo",
        message: "llms.txt must name Zoom Into Homes and list first-party process URLs",
      });
    }
  }
  if (siteIdentity.siteName !== "Zoom Into Homes") {
    findings.push({
      severity: "error",
      area: "seo",
      message: `siteName is ${siteIdentity.siteName}, expected Zoom Into Homes`,
    });
  }

  const logoPath = join(process.cwd(), "components/site/SiteLogo.tsx");
  if (!existsSync(logoPath)) {
    findings.push({
      severity: "error",
      area: "seo",
      message: "SiteLogo.tsx is missing — header brand would split into ZoomInto Homes",
    });
  } else {
    const logo = readFileSync(logoPath, "utf8");
    if (!logo.includes("site-logo-wordmark")) {
      findings.push({
        severity: "error",
        area: "seo",
        message: "Logo wordmark must be one inline phrase so the space in Zoom Into Homes cannot collapse",
      });
    }
    if (!logo.includes(" Into Homes")) {
      findings.push({
        severity: "error",
        area: "seo",
        message: "Logo must include a space before Into Homes",
      });
    }
  }

  for (const [key, meta] of Object.entries(pageMeta)) {
    if (key === "home") continue;
    if (meta.title.includes("| Zoom Into Homes")) {
      findings.push({
        severity: "error",
        area: "seo",
        message: `${key} title already includes | Zoom Into Homes; the layout template would double the brand`,
      });
    }
  }

  for (const [page, enhance] of Object.entries(pageSeoEnhance)) {
    if (enhance.faqs.length < 3) {
      findings.push({
        severity: "error",
        area: "schema",
        message: `${page}: need at least 3 FAQs for AEO/FAQPage`,
      });
    }
    if (enhance.answerBlock.split(/\s+/).length < 20) {
      findings.push({
        severity: "warning",
        area: "schema",
        message: `${page}: answerBlock is short for GEO extraction`,
      });
    }
    if (!enhance.answerBlock.includes("Zoom Into Homes")) {
      findings.push({
        severity: "error",
        area: "seo",
        message: `${page}: GEO answerBlock must name Zoom Into Homes`,
      });
    }
    if (
      !enhance.entityPhrases.some((phrase) =>
        phrase.toLowerCase().includes("zoom into homes"),
      )
    ) {
      findings.push({
        severity: "error",
        area: "seo",
        message: `${page}: entity line must include a Zoom Into Homes variation`,
      });
    }
  }

  return findings;
}

export function auditPerformanceTraps(): AuditFinding[] {
  const findings: AuditFinding[] = [];
  const layout = readFileSync(join(process.cwd(), "app/layout.tsx"), "utf8");
  if (layout.includes("assets.calendly.com/assets/external/widget.css")) {
    findings.push({
      severity: "error",
      area: "performance",
      message: "Root layout still loads Calendly CSS in the document head",
    });
  }
  if (layout.includes("assets.calendly.com/assets/external/widget.js")) {
    findings.push({
      severity: "error",
      area: "performance",
      message: "Root layout still loads Calendly JS on every page",
    });
  }
  if (layout.includes("realscout-web-components.umd.js")) {
    findings.push({
      severity: "error",
      area: "performance",
      message:
        "Root layout still loads the home-search widget script on the critical path",
    });
  }
  if (layout.includes('strategy="afterInteractive"')) {
    findings.push({
      severity: "error",
      area: "performance",
      message:
        "Root layout still uses afterInteractive for a third-party script",
    });
  }

  const footer = readFileSync(
    join(process.cwd(), "components/site/SiteFooter.tsx"),
    "utf8",
  );
  if (footer.includes("CalendlyInlineSection")) {
    findings.push({
      severity: "error",
      area: "performance",
      message: "Footer still embeds a full Calendly iframe",
    });
  }

  const nextConfig = readFileSync(join(process.cwd(), "next.config.js"), "utf8");
  if (nextConfig.includes("3840")) {
    findings.push({
      severity: "error",
      area: "performance",
      message: "next.config.js still allows 3840px image variants",
    });
  }
  if (/transpileClientSDK:\s*true/.test(nextConfig)) {
    findings.push({
      severity: "error",
      area: "performance",
      message: "Sentry still transpiles the client SDK for IE11",
    });
  }

  const sentryClient = readFileSync(
    join(process.cwd(), "sentry.client.config.ts"),
    "utf8",
  );
  if (sentryClient.includes("replayIntegration")) {
    findings.push({
      severity: "error",
      area: "performance",
      message: "Sentry Session Replay is still bundled on every page",
    });
  }

  return findings;
}

export function auditLeadForms(): AuditFinding[] {
  const findings: AuditFinding[] = [];
  const appPages: string[] = [];
  walkFiles("app", appPages);

  const bannedImports = ["ConsultationForm", "LeadCaptureForm"] as const;
  const bannedPatterns = [
    { pattern: /<form\b/i, message: "still renders an HTML form" },
    {
      pattern: /type\s*=\s*["']email["']/i,
      message: "still has an email signup input",
    },
  ] as const;

  for (const file of appPages.filter((item) => item.endsWith("/page.tsx"))) {
    const rel = relative(process.cwd(), file);
    const source = readFileSync(file, "utf8");

    for (const imp of bannedImports) {
      if (source.includes(imp)) {
        findings.push({
          severity: "error",
          area: "seo",
          message: `${rel} still imports ${imp}`,
        });
      }
    }
    for (const { pattern, message } of bannedPatterns) {
      if (pattern.test(source)) {
        findings.push({
          severity: "error",
          area: "seo",
          message: `${rel} ${message}`,
        });
      }
    }
  }

  const afterHero = readFileSync(
    join(process.cwd(), "components/site/AfterHeroWidgets.tsx"),
    "utf8",
  );
  if (!/showCalendly\s*=\s*false/.test(afterHero)) {
    findings.push({
      severity: "error",
      area: "seo",
      message: "AfterHeroWidgets must not stack Calendly under the hero",
    });
  }
  if (!/listingDensity\s*=\s*"three"/.test(afterHero)) {
    findings.push({
      severity: "error",
      area: "seo",
      message: "AfterHeroWidgets must default to three listing cards",
    });
  }

  if (existsSync(join(process.cwd(), "components/site/ConsultationForm.tsx"))) {
    findings.push({
      severity: "error",
      area: "seo",
      message: "ConsultationForm still exists; use Calendly instead",
    });
  }

  return findings;
}

export function auditLuxuryPalette(): AuditFinding[] {
  const findings: AuditFinding[] = [];
  const css = readFileSync(join(process.cwd(), "app/globals.css"), "utf8");
  if (/#0f4c4f/i.test(css) || /#14666b/i.test(css)) {
    findings.push({
      severity: "error",
      area: "seo",
      message: "globals.css still uses the old teal palette instead of navy and gold",
    });
  }
  if (!/--navy:\s*#0e1a2b/i.test(css)) {
    findings.push({
      severity: "error",
      area: "seo",
      message: "globals.css is missing the luxury navy token",
    });
  }
  if (!/--gold:\s*#c4a574/i.test(css)) {
    findings.push({
      severity: "error",
      area: "seo",
      message: "globals.css is missing the champagne gold token",
    });
  }
  if (/header-tour-link:hover[\s\S]{0,80}background:\s*var\(--gold\)/.test(css)) {
    findings.push({
      severity: "error",
      area: "seo",
      message: "Header CTA still fills with gold on hover",
    });
  }
  if (/\.site-footer \.button \{[\s\S]{0,120}background:\s*var\(--gold\)/.test(css)) {
    findings.push({
      severity: "error",
      area: "seo",
      message: "Footer primary button still uses a gold fill",
    });
  }
  const widgets = readFileSync(join(process.cwd(), "content/widgets.ts"), "utf8");
  if (!widgets.includes("primary_color") || !widgets.includes("0e1a2b")) {
    findings.push({
      severity: "error",
      area: "seo",
      message: "Calendly embed URL must set navy primary_color",
    });
  }
  const home = readFileSync(join(process.cwd(), "app/page.tsx"), "utf8");
  if (home.includes("CalendlyInlineSection")) {
    findings.push({
      severity: "error",
      area: "seo",
      message: "Homepage must use the shared after-content scheduler, not a page-level embed",
    });
  }
  const hero = readFileSync(
    join(process.cwd(), "components/site/PageHero.tsx"),
    "utf8",
  );
  if (hero.includes("Book a time")) {
    findings.push({
      severity: "error",
      area: "seo",
      message: "PageHero still renders a fourth Book a time button",
    });
  }
  if (!/singleCta = true/.test(hero)) {
    findings.push({
      severity: "error",
      area: "seo",
      message: "PageHero must default to one CTA on every page",
    });
  }
  if (!/listingDensity = "three"/.test(hero)) {
    findings.push({
      severity: "error",
      area: "seo",
      message: "PageHero must default to three listing cards",
    });
  }
  const layout = readFileSync(join(process.cwd(), "app/layout.tsx"), "utf8");
  if (!layout.includes("SiteCalendly")) {
    findings.push({
      severity: "error",
      area: "seo",
      message: "Root layout must render the after-content scheduler on every page",
    });
  }
  if (!layout.includes("#0E1A2B")) {
    findings.push({
      severity: "error",
      area: "seo",
      message: "Browser theme-color must match luxury navy",
    });
  }
  return findings;
}

export function runSiteAudit(): AuditFinding[] {
  return [
    ...auditRealtorSlang(),
    ...auditBuyerSellerLanguage(),
    ...auditImages(),
    ...auditSeoAndSchema(),
    ...auditLeadForms(),
    ...auditLuxuryPalette(),
    ...auditPerformanceTraps(),
  ];
}

export function formatAuditReport(findings: AuditFinding[]): string {
  if (findings.length === 0) {
    return "Site audit passed: slang, buyer/seller language, images, schema, lead forms, and performance traps are clean.";
  }
  return findings
    .map((finding) => `[${finding.severity.toUpperCase()}] ${finding.area}: ${finding.message}`)
    .join("\n");
}
