import { describe, it, expect } from "vitest";
import { readAllPosts, COLUMN } from "@/lib/blog";
import { displayPrice, PRICING } from "@/lib/pricing";
import { storeProducts } from "@/lib/store";
import { readingGuide, storeAnswer } from "@/lib/storeAnswer";
import { storeServiceLd } from "@/lib/seo";

const products = storeProducts(PRICING);
describe("product answers and structured prices", () => {
  it("distinguishes the homepage price from the optional logo", () => {
    const result = storeAnswer(products.find(p => p.id === "homepage")!);
    expect(result.minimum).toBe(149000);
    expect(result.answer).toContain("163,900원");
  });
  it("does not convert inquiry options into numeric offers", () => {
    const postIds = new Set(readAllPosts(COLUMN.dir).map(p => p.slug));
    for (const p of products) {
      expect(postIds.has(readingGuide[p.id][0])).toBe(true);
      const data = storeServiceLd(p);
      const fixed = p.options.filter(o => displayPrice(o).kind === "order");
      expect(data.offers ?? []).toHaveLength(fixed.length);
      fixed.forEach((o, i) => {
        const terms = data.offers[i].priceSpecification;
        expect(terms.valueAddedTaxIncluded).toBe(false);
        expect(terms[displayPrice(o).from ? "minPrice" : "price"]).toBe(displayPrice(o).amount);
      });
    }
  });
});