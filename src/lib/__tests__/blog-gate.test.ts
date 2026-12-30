// Publish gate (skill content.md 4-4) — runs over every post that isn't a
// draft. The deploy workflow runs `npm test` before building, so a post that
// fails here never reaches production.

import { describe, expect, it } from "vitest";
import path from "node:path";
import { BLOG_PATH, COLUMN, readAllPosts, validatePost, type Post } from "@/lib/blog";
import { knownPathsOn } from "@/lib/postPaths";

const posts = readAllPosts(path.join(process.cwd(), "content", "blog")).filter((p) => p.status !== "draft");
const columns = readAllPosts(COLUMN.dir).filter((p) => p.status !== "draft");

/** Paths live on a given date: a scheduled post may only link to posts already published by then. */
const dated = [
  ...posts.map((p) => ({ path: `${BLOG_PATH}${p.slug}/`, date: p.datePublished })),
  ...columns.map((p) => ({ path: `${COLUMN.path}${p.slug}/`, date: p.datePublished })),
];
const knownOn = (date: string) => knownPathsOn(date, dated);
const allSlugs = new Set(posts.map((p) => p.slug));
const columnSlugs = new Set(columns.map((p) => p.slug));

describe("blog publish gate", () => {
  it("has at least one published post", () => {
    expect(posts.length).toBeGreaterThan(0);
  });

  it.each(posts.map((p) => [p.slug, p] as [string, Post]))("%s passes the gate", (_slug, p) => {
    expect(validatePost(p, { knownPaths: knownOn(p.datePublished), allSlugs })).toEqual([]);
  });

  it("titles, descriptions, questions and slugs are unique", () => {
    for (const key of ["title", "description", "question", "slug"] as const) {
      const values = posts.map((p) => p[key]);
      expect(new Set(values).size, key).toBe(values.length);
    }
  });
});

describe("column publish gate", () => {
  it("has at least one published column", () => {
    expect(columns.length).toBeGreaterThan(0);
  });

  it.each(columns.map((p) => [p.slug, p] as [string, Post]))("%s passes the gate", (_slug, p) => {
    expect(validatePost(p, { knownPaths: knownOn(p.datePublished), allSlugs: columnSlugs, hubPath: COLUMN.path })).toEqual([]);
  });

  it("titles, descriptions, questions and slugs are unique across blog and columns", () => {
    for (const key of ["title", "description", "question", "slug"] as const) {
      const values = [...posts, ...columns].map((p) => p[key]);
      expect(new Set(values).size, key).toBe(values.length);
    }
  });
});

describe("validatePost catches problems", () => {
  const good = posts[0];
  it("missing question / long answer / no sources / no reviewer", () => {
    const bad = { ...good, question: "", answer: "가".repeat(81), sources: [], reviewedBy: "" };
    const e = validatePost(bad);
    expect(e.join()).toMatch(/question/);
    expect(e.join()).toMatch(/answer/);
    expect(e.join()).toMatch(/sources/);
    expect(e.join()).toMatch(/reviewedBy/);
  });
  it("broken internal link and missing data date", () => {
    const bad = { ...good, body: "[허브](/blog/) [a](/tools/nope/) [b](/tools/vat/)", data_asof: "2026-01-01" };
    const e = validatePost(bad, { knownPaths: knownOn("9999-12-31") });
    expect(e.join()).toMatch(/끊긴 내부 링크: \/tools\/nope\//);
    expect(e.join()).toMatch(/data_asof/);
  });
});

describe("renderMarkdown", () => {
  it("keeps ~ ranges literal (no strikethrough)", async () => {
    const { renderMarkdown } = await import("@/lib/blog");
    const html = renderMarkdown("기준소득월액 41만~659만 원, 2,400~3,400원");
    expect(html).not.toContain("<del>");
    expect(html).toContain("41만~659만 원");
  });
});

describe("bold text", () => {
  it("is bold even when Korean follows a closing mark right away", async () => {
    const { renderMarkdown } = await import("@/lib/blog");
    expect(renderMarkdown("매입 금액의 **0.5%**를 빼 줘요")).toContain("<strong>0.5%</strong>를");
    expect(renderMarkdown("손님은 **\"어디서 + 무엇을\"**로 검색해요")).toContain("<strong>&quot;어디서 + 무엇을&quot;</strong>로");
    expect(renderMarkdown("**[가격표](/pricing/)**를 보세요")).toContain('<strong><a href="/pricing/">가격표</a></strong>를');
    // Unsafe HTML stays text inside bold, and code keeps its asterisks.
    expect(renderMarkdown("**<b>x</b>!**가")).not.toContain("<b>");
    expect(renderMarkdown("`a ** b ** c`")).toContain("a ** b ** c");
    expect(renderMarkdown("2 ** 3 ** 4")).toContain("2 ** 3 ** 4");
  });

  it("no post shows raw asterisks", async () => {
    const { renderMarkdown } = await import("@/lib/blog");
    const raw = [...posts, ...columns].filter((p) => renderMarkdown(p.body).includes("**")).map((p) => p.slug);
    expect(raw).toEqual([]);
  });
});

describe("markdown tables", () => {
  it("right-aligns number cells only", async () => {
    const { renderMarkdown } = await import("@/lib/blog");
    const html = renderMarkdown("| 상품 | 단가 | 메모 |\n|---|---|---|\n| 블로그 실명 배포 | 1,200원 | 실명 블로그 |\n| 리워드 | 25~99원 | 일 100타 |\n| 마진율 | **50%** | - |");
    expect(html).toContain('<td class="num-cell">1,200원</td>');
    expect(html).toContain('<td class="num-cell">25~99원</td>');
    expect(html).toContain('<td class="num-cell"><strong>50%</strong></td>');
    expect(html).toContain("<td>블로그 실명 배포</td>");
    expect(html).toContain("<td>일 100타</td>");
  });
});
