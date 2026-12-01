import Link from "next/link";
import { crawlIndexGroups } from "@/content/crawl-index";
import { helpNav, primaryNav } from "@/content/site";

type CrawlIndexProps = {
  placement: "article" | "footer";
};

const alreadyInChrome = new Set<string>([
  ...primaryNav.map((item) => item.href),
  ...helpNav.map((item) => item.href),
  "/examples/walkthrough",
]);

/**
 * In-content and footer links to the guides Google has discovered and not crawled.
 * Article placement repeats the full set on home, about, and contact.
 * Footer placement adds only the URLs missing from the header and help line.
 */
export default function CrawlIndex({ placement }: CrawlIndexProps) {
  const groups =
    placement === "article"
      ? crawlIndexGroups
      : crawlIndexGroups
          .map((group) => ({
            ...group,
            links: group.links.filter(
              (link) => !alreadyInChrome.has(link.href),
            ),
          }))
          .filter((group) => group.links.length > 0);

  return (
    <nav
      className={
        placement === "footer"
          ? "crawl-index crawl-index-footer"
          : "crawl-index"
      }
      aria-labelledby={
        placement === "footer" ? "footer-guides-heading" : "site-guides-heading"
      }
    >
      <h2
        id={
          placement === "footer"
            ? "footer-guides-heading"
            : "site-guides-heading"
        }
      >
        Guides on this site
      </h2>
      <div className="crawl-index-groups">
        {groups.map((group) => (
          <section key={group.heading}>
            <h3>{group.heading}</h3>
            <ul>
              {group.links.map((link) => (
                <li key={link.href}>
                  <Link href={link.href}>{link.label}</Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </nav>
  );
}
