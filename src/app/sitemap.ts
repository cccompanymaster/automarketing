import type { MetadataRoute } from "next";
import { PRODUCT_SLUGS, GROUP_KEYS } from "@/lib/products";
import { CALCULATORS, CALC_HUB_PATH, CALC_REVIEWED_AT } from "@/lib/calc/registry";
import { PRIVACY, TERMS } from "@/lib/legal";
import { BLOG, COLUMN, getPublishedPosts, type Collection } from "@/lib/blog";
import { NOTICES, NOTICE_PATH } from "@/lib/notices";
import { PRICING } from "@/lib/pricing";
import { storeProducts } from "@/lib/store";

// Emit a static sitemap.xml at build time (required by output: "export").
export const dynamic = "force-static";

// TODO(backend): set NEXT_PUBLIC_SITE_URL to the production domain.
const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://selfmarketing.ai.kr";

// Only these service and group pages changed their catalog links or offer data.
const SERVICE_LASTMOD: Record<string, string | undefined> = {
  place: "2026-12-11",
  shopping: "2026-12-11",
  blog: "2026-12-11",
  "blog-neighbor": "2026-12-11",
  press: "2026-12-11",
  instagram: "2026-12-11",
  youtube: "2026-12-11",
  kakaomap: "2026-12-11",
  cafe: "2026-12-11",
  daangn: "2026-12-11",
  "ai-influencer": "2026-12-11",
  "place-map": "2026-12-25",
  "blog-pack": "2026-12-25",
};

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: `${SITE_URL}/`, priority: 1, lastModified: ["2026-12-21", ...[BLOG, COLUMN].flatMap(c => getPublishedPosts(c).slice(0, 3).map(p => p.dateModified))].sort().pop() },
    ...GROUP_KEYS.map((key) => ({
      url: `${SITE_URL}/services/${key}/`,
      priority: 0.85, lastModified: SERVICE_LASTMOD[key],
    })),
    ...PRODUCT_SLUGS.map((slug) => ({
      url: `${SITE_URL}/services/${slug}/`,
      priority: 0.8, lastModified: SERVICE_LASTMOD[slug],
    })),
    // Store opened to guests / FAQ page added on these dates (real changes, not freshness bait).
    { url: `${SITE_URL}/app/`, priority: 0.6, lastModified: "2026-12-26" },
    { url: `${SITE_URL}/pricing/`, priority: 0.9, lastModified: "2026-12-21" },
    { url: `${SITE_URL}/tools/blog-writer/`, priority: 0.7 },
    ...storeProducts(PRICING).map((p) => ({
      url: `${SITE_URL}/store/${p.id}/`,
      priority: 0.7,
      lastModified: "2026-12-21", // Product image descriptions and related product previews.
    })),
    // lastmod only where we know the real change date (no fake freshness).
    { url: `${SITE_URL}${CALC_HUB_PATH}`, priority: 0.8, lastModified: CALC_REVIEWED_AT },
    ...CALCULATORS.map((c) => ({ url: `${SITE_URL}${c.path}`, priority: 0.7, lastModified: ["payroll", "startup-cost", "startup-runway"].includes(c.slug) ? [CALC_REVIEWED_AT, "2026-12-25"].sort().pop() : CALC_REVIEWED_AT })),
    { url: `${SITE_URL}/tools/rates/`, priority: 0.8, lastModified: CALC_REVIEWED_AT },
    ...postEntries(BLOG),
    ...postEntries(COLUMN),
    { url: `${SITE_URL}/terms/`, priority: 0.2, lastModified: TERMS.updatedAt },
    { url: `${SITE_URL}/faq/`, priority: 0.6, lastModified: "2026-12-25" },
    { url: `${SITE_URL}${NOTICE_PATH}`, priority: 0.3, lastModified: NOTICES[0]?.date },
    ...NOTICES.map((n) => ({ url: `${SITE_URL}${NOTICE_PATH}${n.slug}/`, priority: 0.3, lastModified: n.date })),
    { url: `${SITE_URL}/privacy/`, priority: 0.2, lastModified: PRIVACY.updatedAt },
    { url: `${SITE_URL}/account-deletion/`, priority: 0.2, lastModified: "2026-12-27" },
  ];
}

/** Blog hub + posts; lastmod = the post's real dateModified. */
function postEntries(c: Collection): MetadataRoute.Sitemap {
  const posts = getPublishedPosts(c);
  if (posts.length === 0) return [];
  const newest = ["2026-12-25", ...posts.map((p) => p.dateModified)].sort().pop();
  return [
    { url: `${SITE_URL}${c.path}`, priority: 0.7, lastModified: newest },
    ...posts.map((p) => ({ url: `${SITE_URL}${c.path}${p.slug}/`, priority: 0.7, lastModified: p.dateModified })),
  ];
}
