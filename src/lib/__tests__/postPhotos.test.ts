import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { BLOG, COLUMN, readAllPosts } from "@/lib/blog";
import { blogPhoto, columnPhoto } from "@/lib/columnPhoto";

describe("article photographs", () => {
  for (const [collection, pick] of [[BLOG, blogPhoto], [COLUMN, columnPhoto]] as const) {
    it(`pairs every ${collection.name} manuscript with two local sizes and an alt`, () => {
      for (const { slug } of readAllPosts(collection.dir)) {
        const { image, thumbnail, alt } = pick(slug);
        expect(alt?.trim(), slug).toBeTruthy();
        expect(thumbnail, slug).toBe(image.replace("-1200.webp", "-480.webp"));
        for (const src of [image, thumbnail]) {
          const file = src.split("?")[0].replace(/^.*\/assets\//, "assets/");
          expect(existsSync(path.join(process.cwd(), "public", file)), slug + " " + file).toBe(true);
        }
      }
    });
  }

  it("matches the subject and supplies an image even for a new slug", () => {
    expect(blogPhoto("parental-leave-employer").image).toContain("family-leave-1200");
    expect(blogPhoto("overtime-night-holiday-pay").image).toContain("night-hours-1200");
    expect(blogPhoto("new-example-subject").alt).toBeTruthy();
  });
});
