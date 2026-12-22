// Sub-blog content layer (server/build-time only — reads content/blog/*.md).
//
// One Markdown file per question. Its frontmatter is the single source for the
// rendered page AND its JSON-LD (Article + FAQPage), so visible text and
// structured data can't drift apart. `validatePost` is the publish gate; the
// vitest suite runs it over every post and the deploy workflow runs the tests
// before building, so a post that fails the gate never ships.

import fs from "node:fs";
import path from "node:path";
import matter from "gray-matter";
import { BLOG_PATH, metaFromData, renderMarkdown, type Post } from "@/lib/postGate";

export const BLOG_DIR = path.join(process.cwd(), "content", "blog");
export { BLOG_PATH };

/**
 * A post collection: one content directory rendered under one URL path.
 * 사장님 블로그 (/blog/) answers money/labor questions; 마케팅 칼럼 게시판
 * (/column/) covers marketing services. Same format and publish gate.
 */
export interface Collection {
  dir: string;
  path: string;
  /** Display name (breadcrumbs, JSON-LD author link label). */
  name: string;
}

export const BLOG: Collection = { dir: BLOG_DIR, path: BLOG_PATH, name: "사장님 블로그" };
export const COLUMN: Collection = {
  dir: path.join(process.cwd(), "content", "column"),
  path: "/column/",
  name: "마케팅 칼럼",
};

export type { PostType, PostStatus, PostSource, PostFaq, PostMeta, Post } from "@/lib/postGate";
export { renderMarkdown, markNumberCells, internalLinks, validatePost, metaFromData } from "@/lib/postGate";

/** Every post file, any status (for the gate). */
export function readAllPosts(dir = BLOG_DIR): Post[] {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".md") && !f.startsWith("_"))
    .map((f) => {
      const raw = fs.readFileSync(path.join(dir, f), "utf8");
      const { data, content } = matter(raw);
      const meta = metaFromData(data, path.basename(f, ".md"));
      return { ...meta, body: content.trim(), html: renderMarkdown(content) };
    });
}

/**
 * Today in KST (YYYY-MM-DD). Scheduled posts carry a future datePublished and
 * stay hidden until a build on or after that date; the deploy workflow
 * rebuilds daily at 00:01 KST. BUILD_DATE overrides it (previews, tests).
 */
export function todayKst(now: Date = new Date()): string {
  if (process.env.BUILD_DATE) return process.env.BUILD_DATE;
  return new Date(now.getTime() + 9 * 3600_000).toISOString().slice(0, 10);
}

/** Published posts, newest first — what the site renders (scheduled ones once their date arrives). */
export function getPublishedPosts(c: Collection = BLOG): Post[] {
  const today = todayKst();
  return readAllPosts(c.dir)
    .filter((p) => p.status === "published" || p.status === "refresh-needed")
    .filter((p) => p.datePublished <= today)
    .sort((a, b) => b.datePublished.localeCompare(a.datePublished));
}

export function getPost(slug: string, c: Collection = BLOG): Post | undefined {
  return getPublishedPosts(c).find((p) => p.slug === slug);
}

/** Use a single, date-gated collection for both editorial and chronological links. */
export function articleLinks(post: Post, c: Collection) {
  const posts = getPublishedPosts(c);
  const index = posts.findIndex((p) => p.slug === post.slug);
  const bySlug = new Map(posts.map((p) => [p.slug, p]));
  const related = Array.from(new Set(post.related))
    .map((slug) => bySlug.get(slug))
    .filter((p): p is Post => !!p && p.slug !== post.slug);
  const neighbors = index < 0 ? [] : [
    { label: "이전 글", article: posts[index + 1] },
    { label: "다음 글", article: posts[index - 1] },
  ].filter(({ article }) => article && !related.includes(article));
  return { related, neighbors };
}

