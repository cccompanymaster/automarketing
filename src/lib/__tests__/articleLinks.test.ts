import { describe, it, expect, vi } from "vitest";
import { articleLinks, BLOG, COLUMN, getPublishedPosts } from "@/lib/blog";

describe.each([BLOG, COLUMN])("$name public article navigation", (collection) => {
  it("links to adjacent published posts once, without linking back to itself", () => {
    const posts = getPublishedPosts(collection);
    const index = Math.floor(posts.length / 2);
    const current = posts[index];
    const neighbor = posts[index + 1];
    expect(neighbor).toBeDefined();
    const { related, neighbors } = articleLinks({
      ...current,
      related: [current.slug, neighbor.slug, neighbor.slug, "does-not-exist"],
    }, collection);
    expect(related.map((p) => p.slug)).toEqual([neighbor.slug]);
    expect(neighbors.map((n) => n.article.slug)).toEqual([posts[index - 1].slug]);
  });

  it("does not leak upcoming posts or link past the archive boundary", () => {
    const posts = getPublishedPosts(collection);
    const oldest = posts.at(-1)!;
    try {
      vi.stubEnv("BUILD_DATE", oldest.datePublished);
      const visible = getPublishedPosts(collection);
      const { related, neighbors } = articleLinks({ ...oldest, related: [posts[0].slug] }, collection);
      expect(related).toEqual([]);
      expect(neighbors.map((n) => n.article.slug)).toEqual(visible.slice(-2, -1).map((p) => p.slug));
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
