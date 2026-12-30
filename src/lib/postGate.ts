// Publish gate and Markdown rendering — pure (no fs), so the admin manuscript
// editor can run the same checks in the browser before saving.

import { Marked, type Tokens } from "marked";

export const BLOG_PATH = "/blog/";

export type PostType = "question" | "data" | "glossary" | "buildlog" | "comparison";
export type PostStatus = "draft" | "review" | "published" | "refresh-needed" | "merged";

export interface PostSource {
  name: string;
  url: string;
}

export interface PostFaq {
  q: string;
  a: string;
}

export interface PostMeta {
  title: string;
  slug: string;
  /** The search phrase this post answers, verbatim. */
  question: string;
  /** Direct answer — rendered as the first paragraph. */
  answer: string;
  description: string;
  type: PostType;
  datePublished: string;
  /** Change only when the content really changes. */
  dateModified: string;
  /** Reference date of the numbers in the body. */
  data_asof: string;
  author: string;
  /** Who fact-checked the numbers against the sources. */
  reviewedBy: string;
  sources: PostSource[];
  faq: PostFaq[];
  /** Slugs of related posts (side links). */
  related: string[];
  status: PostStatus;
  /** Change log lines shown under the post, newest first. */
  changelog: string[];
  /** Card-news thumbnail headline; "|" breaks the line. Falls back to question. */
  thumb?: string;
  emoji?: string;
  /** Original thumbnail theme retained for older manuscripts. */
  theme?: string;
}

export interface Post extends PostMeta {
  /** Markdown body (after the direct answer). */
  body: string;
  html: string;
}

export const asDate = (v: unknown): string => (v instanceof Date ? v.toISOString().slice(0, 10) : String(v ?? ""));

/** Frontmatter object → typed meta (file frontmatter or a database row). */
export function metaFromData(data: Record<string, unknown>, fallbackSlug: string): PostMeta {
  return {
    title: String(data.title ?? ""),
    slug: String(data.slug ?? fallbackSlug),
    question: String(data.question ?? ""),
    answer: String(data.answer ?? ""),
    description: String(data.description ?? ""),
    type: (data.type as PostType) ?? "question",
    datePublished: asDate(data.datePublished),
    dateModified: asDate(data.dateModified),
    data_asof: asDate(data.data_asof),
    author: String(data.author ?? ""),
    reviewedBy: String(data.reviewedBy ?? ""),
    sources: (data.sources as PostSource[]) ?? [],
    faq: (data.faq as PostFaq[]) ?? [],
    related: (data.related as string[]) ?? [],
    status: (data.status as PostStatus) ?? "draft",
    changelog: (data.changelog as string[]) ?? [],
    thumb: data.thumb ? String(data.thumb) : undefined,
    emoji: data.emoji ? String(data.emoji) : undefined,
    theme: data.theme ? String(data.theme) : undefined,
  };
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Markdown → HTML. Korean copy uses "~" for ranges (2,400~3,400원), which GFM
 * would turn into strikethrough — escape it so it always renders literally.
 */
export function renderMarkdown(md: string): string {
  const html = md_.parse(md.replace(/~/g, "\\~"), { async: false }) as string;
  return markNumberCells(html);
}

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Links may only go to the site, http(s), mail or phone — never javascript:/data: URLs. */
export function safeHref(href: string): string | null {
  const h = href.trim();
  if (h.startsWith("//")) return null; // protocol-relative: another site
  if (/^(\/|#|\.{1,2}\/)/.test(h)) return h;
  if (/^(https?:|mailto:|tel:)/i.test(h)) return h;
  return null;
}

// Posts and notices are edited in the admin screen and rendered with
// dangerouslySetInnerHTML, so raw HTML is shown as text and unsafe link
// schemes are dropped: a hijacked admin account can't plant a script.
const md_ = new Marked({
  extensions: [
    {
      // Standard Markdown leaves "**20%**를" as is: a closing mark after %, ) or a quote
      // can't be followed by a letter. Korean particles always follow directly, so accept it.
      name: "koreanStrong",
      level: "inline",
      start: (src) => src.indexOf("**"),
      tokenizer(src) {
        const m = /^\*\*(?![\s*])((?:[^*\n]|\*(?!\*))+?)(?<!\s)\*\*(?!\*)/.exec(src);
        return m ? { type: "strong", raw: m[0], text: m[1], tokens: this.lexer.inlineTokens(m[1]) } : undefined;
      },
    },
  ],
  renderer: {
    html({ text }: Tokens.HTML | Tokens.Tag) {
      return escapeHtml(text);
    },
    link({ href, title, tokens }: Tokens.Link) {
      const text = this.parser.parseInline(tokens);
      const safe = safeHref(href);
      if (!safe) return text;
      return `<a href="${escapeHtml(safe)}"${title ? ` title="${escapeHtml(title)}"` : ""}>${text}</a>`;
    },
    image({ href, title, text }: Tokens.Image) {
      const safe = safeHref(href);
      if (!safe || /^(mailto|tel):/i.test(safe)) return escapeHtml(text);
      return `<img src="${escapeHtml(safe)}" alt="${escapeHtml(text)}"${title ? ` title="${escapeHtml(title)}"` : ""}>`;
    },
  },
});

/** A table cell that is just an amount, rate or count ("19,900원", "50%", "5건", "1~6위"). */
const NUMERIC_CELL = /^[\s+\-−~약]*[\d][\d,.]*(?:\s*[~\-–]\s*[\d,.]+)?\s*(?:원|%|캐시|건|명|개|장|회|일|시간|분|위|년|개월|만 원|원부터|원 ~|배)?(?:\s*\(.*\))?\s*$/;

/**
 * Number cells line up on the right with even-width digits (the dataviz table
 * rule); text cells stay left. Tables are wrapped so they scroll on phones.
 */
export function markNumberCells(html: string): string {
  return html
    .replace(/<td>([^<]*)<\/td>/g, (m, text: string) => (NUMERIC_CELL.test(text.replace(/&nbsp;/g, " ")) ? `<td class="num-cell">${text}</td>` : m))
    .replace(/<td><strong>([^<]*)<\/strong><\/td>/g, (m, text: string) =>
      NUMERIC_CELL.test(text) ? `<td class="num-cell"><strong>${text}</strong></td>` : m,
    );
}

/** Internal links (site-relative) found in the Markdown body. */
export function internalLinks(body: string): string[] {
  return [...body.matchAll(/\]\((\/[^)\s#]*)(?:#[^)]*)?\)/g)].map((m) => m[1]);
}

/**
 * Publish gate (content.md 4-4). Returns problems; empty = may publish.
 * `knownPaths` lets the caller check that internal links resolve.
 */
export function validatePost(
  p: Post,
  opts: { knownPaths?: Set<string>; allSlugs?: Set<string>; hubPath?: string } = {},
): string[] {
  const hub = opts.hubPath ?? BLOG_PATH;
  const e: string[] = [];
  const len = (s: string) => [...s].length;
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(p.slug)) e.push("slug: 영문 소문자·숫자·하이픈만 (날짜 없이)");
  if (!p.title || len(p.title) > 60) e.push("title: 1~60자");
  if (!p.question) e.push("question: 비어 있으면 발행 불가");
  if (!p.answer || len(p.answer) > 80) e.push("answer: 1~80자 직답");
  if (len(p.description) < 70 || len(p.description) > 160) e.push("description: 70~160자");
  for (const k of ["datePublished", "dateModified", "data_asof"] as const) {
    if (!DATE.test(p[k])) e.push(`${k}: YYYY-MM-DD`);
  }
  if (p.dateModified < p.datePublished) e.push("dateModified < datePublished");
  if (p.data_asof > p.dateModified) e.push("data_asof가 dateModified보다 늦음");
  if (!p.author) e.push("author: 저자 서명 필요");
  if (!p.reviewedBy) e.push("reviewedBy: 수치 검수자 필요 (AI 초안 정책)");
  if (p.sources.length === 0 || p.sources.some((s) => !s.name || !/^https:\/\//.test(s.url)))
    e.push("sources: 1개 이상, https URL");
  if (p.faq.length < 2 || p.faq.some((f) => !f.q || !f.a)) e.push("faq: 2개 이상");
  const links = internalLinks(p.body);
  if (!links.some((l) => l === hub || l === BLOG_PATH || l.startsWith("/tools/"))) e.push("내부 링크: 상향(허브) 1개 필요");
  if (new Set(links).size < 3) e.push("내부 링크: 3개 이상 (허브 1 + 관련 2)");
  if (opts.knownPaths) {
    for (const l of links) {
      const norm = l.endsWith("/") ? l : `${l}/`;
      if (!opts.knownPaths.has(norm)) e.push(`끊긴 내부 링크: ${l}`);
    }
  }
  if (opts.allSlugs) for (const r of p.related) if (!opts.allSlugs.has(r)) e.push(`related 없는 글: ${r}`);
  if (!p.body.includes(p.data_asof)) e.push("본문에 data_asof(기준일) 표기 필요");
  if (/^#\s/m.test(p.body)) e.push("본문에 H1(#) 금지 — h1은 title");
  return e;
}
