import { describe, expect, it } from "vitest";
import { BLOG, COLUMN, readAllPosts, type Post } from "@/lib/blog";
import type { DbPostRow } from "@/lib/contentPosts";
import { planSync } from "@/lib/syncPosts";

const repo = { blog: readAllPosts(BLOG.dir), column: readAllPosts(COLUMN.dir) };

/** A database row made from a published column, renamed so it is unique. */
function rowFrom(p: Post, slug: string, patch: Record<string, unknown> = {}, body = p.body): DbPostRow {
  const { body: _b, html: _h, ...meta } = p;
  void _b;
  void _h;
  return {
    collection: "column",
    slug,
    meta: { ...meta, slug, title: `${p.title} (새 글)`, question: `${p.question} 새 글`, description: `${p.description} 새 글`, ...patch },
    body,
  };
}

describe("planSync", () => {
  const base = repo.column.find((p) => p.status === "published")!;

  it("writes a due database post that passes the gate", () => {
    const plan = planSync([rowFrom(base, "db-post-ok")], repo);
    expect(plan.skipped).toEqual([]);
    expect(plan.write.map((w) => w.post.slug)).toEqual(["db-post-ok"]);
  });

  it("skips posts that fail the gate or clash with the repository", () => {
    const plan = planSync(
      [rowFrom(base, "db-post-long", { answer: "가".repeat(81) }), rowFrom(base, base.slug)],
      repo,
    );
    expect(plan.write).toEqual([]);
    expect(plan.skipped.map((s) => s.slug).sort()).toEqual([base.slug, "db-post-long"].sort());
  });

  it("drops a post whose link pointed at a dropped post", () => {
    const bad = rowFrom(base, "db-post-bad", { answer: "가".repeat(81) });
    const linker = rowFrom(
      base,
      "db-post-linker",
      { title: "링크 글", question: "링크 글 질문", description: `${base.description} 링크` },
      `${base.body}\n\n[다른 글](/column/db-post-bad/)`,
    );
    const plan = planSync([bad, linker], repo);
    expect(plan.write).toEqual([]);
    expect(plan.skipped.find((s) => s.slug === "db-post-linker")?.reason).toContain("끊긴 내부 링크");
  });
});
