// Site paths a post may link to — shared by the publish gate test, the deploy
// sync of database posts (scripts/sync-posts.ts) and the admin manuscript
// editor, so all three judge internal links the same way. Pure (no fs).

import { PRICING } from "@/lib/pricing";
import { storeProducts } from "@/lib/store";
import { BLOG_PATH } from "@/lib/postGate";
import { CALCULATORS, CALC_HUB_PATH } from "@/lib/calc/registry";
import { GROUP_KEYS, PRODUCT_SLUGS } from "@/lib/products";

export const COLUMN_PATH = "/column/";

/** Pages that exist regardless of posts. */
export function staticSitePaths(): string[] {
  return [
    "/",
    "/start/",
    "/terms/",
    "/privacy/",
    CALC_HUB_PATH,
    "/tools/rates/",
    "/tools/blog-writer/",
    BLOG_PATH,
    ...CALCULATORS.map((c) => c.path),
    ...PRODUCT_SLUGS.map((s) => `/services/${s}/`),
    ...GROUP_KEYS.map((s) => `/services/${s}/`),
    "/pricing/",
    ...storeProducts(PRICING).map((product) => `/store/${product.id}/`),
    "/notice/",
    COLUMN_PATH,
  ];
}

export interface DatedPath {
  path: string;
  date: string;
}

/**
 * Paths live on `date`: static pages plus posts published by then (a post may
 * only link to posts that are already public on its own publish date).
 */
export function knownPathsOn(date: string, posts: DatedPath[], statics: string[] = staticSitePaths()): Set<string> {
  return new Set([...statics, ...posts.filter((p) => p.date <= date).map((p) => p.path)]);
}
