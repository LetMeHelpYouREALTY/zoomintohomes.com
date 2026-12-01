import type { MetadataRoute } from "next";
import { SITE_ORIGIN, indexablePaths } from "@/lib/site-url";

export default function sitemap(): MetadataRoute.Sitemap {
  // No lastmod: these pages have no stored content-change date, and a build-time
  // date would tell Google every URL changed on each deploy.

  return indexablePaths.map((path) => ({
    url: path === "/" ? SITE_ORIGIN : `${SITE_ORIGIN}${path}`,
    changeFrequency: path === "/" ? ("weekly" as const) : ("monthly" as const),
    priority: path === "/" ? 1 : 0.8,
  }));
}
