import { describe, expect, it } from "vitest";
import { PRODUCTS } from "@/lib/products";
import { PRESS_CATEGORIES } from "@/lib/press";
import { serviceLd } from "@/lib/seo";

describe("service page offers", () => {
  it("only advertises the selected channel on a shared SNS price list", () => {
    expect(serviceLd(PRODUCTS.youtube).offers).toMatchObject([
      { name: "유튜브 조회수", priceSpecification: { minPrice: 10, unitText: "1회", eligibleQuantity: { minValue: 1_000 } } },
      { name: "유튜브 구독자", priceSpecification: { minPrice: 300, unitText: "1명", eligibleQuantity: { minValue: 200 } } },
    ]);
  });

  it("preserves the displayed unit and minimum for neighbor orders", () => {
    const offers = serviceLd(PRODUCTS["blog-neighbor"]).offers;
    expect(offers).toHaveLength(2);
    expect(offers[0]).toMatchObject({
      name: "블로그 서로이웃 추가",
      priceSpecification: { price: 100, unitText: "1명", eligibleQuantity: { minValue: 50 } },
    });
  });

  it("uses distribution prices from the press page", () => {
    const offers = serviceLd(PRODUCTS.press).offers;
    expect(offers).toHaveLength(PRESS_CATEGORIES.length);
    expect(offers[0].priceSpecification).toMatchObject({ minPrice: 50_000, maxPrice: 380_000 });
  });

  it("keeps the AI writing fee and excludes prices for quote-only consulting", () => {
    expect(serviceLd(PRODUCTS.blogwrite).offers).toMatchObject({ price: 500 });
    expect(serviceLd(PRODUCTS.consulting)).not.toHaveProperty("offers");
  });
});
