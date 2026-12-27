import { describe, expect, it } from "vitest";
import { PRICING, displayPrice, minOrderKrw, minOrderLabel, packSize, productPricingItems, quantityText, type PricingItem } from "@/lib/pricing";
import { catalogRows } from "@/lib/catalogSql";
import { PRODUCT_LIST } from "@/lib/products";
import { productFrom, storeProducts } from "@/lib/store";
import { storeAnswer } from "@/lib/storeAnswer";
import { minOrderText } from "@/lib/storeFaq";

const all = PRICING.flatMap((g) => g.items);
const item = (name: string): PricingItem => {
  const found = all.find((i) => i.name === name);
  if (!found) throw new Error(name);
  return found;
};

describe("traffic items are ordered by the week", () => {
  const perDay = ["일반형 리워드", "압축형 미션 리워드", "고순도 체류형 트래픽"];

  it("every orderable traffic/reward item has a 7-day period", () => {
    const traffic = all.filter((i) => /트래픽|리워드/.test(i.name) && i.amountKrw != null && !i.inquiry);
    expect(traffic.map((i) => i.name)).toEqual([...perDay, "카카오맵 트래픽"]);
    for (const i of traffic) expect(i.daily?.dayStep ?? i.spreadDays).toBe(7);
  });

  it("place traffic: 100 hits/day steps × 7 days, and the server checks the total", () => {
    for (const n of perDay) expect([item(n).minQty, item(n).step]).toEqual([100, 100]);
    expect(minOrderKrw(item("일반형 리워드"))).toBe(17_500);
    expect(minOrderLabel(item("일반형 리워드"))).toBe("하루 100타 · 7일 단위");
    const rows = catalogRows().filter((r) => perDay.includes(r.name));
    expect(rows).toHaveLength(3);
    for (const r of rows) expect([r.minQty, r.step]).toEqual([700, 700]);
  });

  it("카카오맵 트래픽: the period changes neither the quantity nor the price", () => {
    expect(minOrderKrw(item("카카오맵 트래픽"))).toBe(10_000);
    expect(catalogRows().find((r) => r.name === "카카오맵 트래픽")).toMatchObject({ minQty: 1, step: 1, amountKrw: 10_000 });
  });
});

describe("listed amounts are unit prices", () => {
  it("minimums are shown as quantities, never as a multiplied amount", () => {
    expect(displayPrice(item("일반형 리워드"))).toMatchObject({ main: "25원", unit: "1타" });
    expect(minOrderLabel(item("비즈프로필 단골 추가"))).toBe("최소 50건");
    expect(minOrderText(item("일반형 리워드"))).toBe("하루 100타 × 7일");
    for (const i of all) expect(`${minOrderLabel(i) ?? ""} ${minOrderText(i) ?? ""}`).not.toMatch(/원/);
    for (const p of storeProducts(PRICING)) {
      const lead = productFrom(p);
      if ((lead.minQty ?? 1) > 1) expect(storeAnswer(p).answer).not.toContain(`${minOrderKrw(lead)!.toLocaleString("ko-KR")}원`);
    }
  });
});

describe("bundles are listed per piece", () => {
  it("shows 1건/1명/1회 prices and keeps the bundle as the order unit", () => {
    const shown = all.filter((i) => packSize(i) > 1).map((i) => `${i.name} ${displayPrice(i).unit} ${displayPrice(i).main} ${minOrderLabel(i)}`);
    expect(shown).toEqual([
      "블로그 이웃 추가 1명 150원 200명 단위",
      "인스타 게시물 좋아요 1건 100원 50건 단위",
      "인스타 팔로워 1명 150원 100명 단위",
      "유튜브 조회수 1회 10원 1,000회 단위",
      "유튜브 구독자 1명 300원 200명 단위",
      "카카오맵 트래픽 1건 10원 1,000건 단위",
      "카카오맵 별점 리뷰 1건 1,800원 10건 단위",
      "카카오맵 내용 리뷰 1건 3,000원 30건 단위",
    ]);
  });

  it("leaves period packages and the charged price alone", () => {
    expect(displayPrice(item("프로젝트 D (60일 관리)"))).toMatchObject({ main: "1,000,000원", unit: "60일" });
    expect(minOrderKrw(item("카카오맵 트래픽"))).toBe(10_000);
    expect(catalogRows().find((r) => r.name === "카카오맵 트래픽")?.amountKrw).toBe(10_000);
  });

  it("hand-written start prices match a listed unit price", () => {
    for (const p of PRODUCT_LIST) {
      const rows = productPricingItems(p.slug).filter((i) => displayPrice(i).kind === "order");
      if (!rows.length) continue;
      const ok = rows.flatMap((i) => {
        const d = displayPrice(i);
        return [`${d.unit}당 ${d.main}`, ...(minOrderLabel(i) ? [] : [d.main])];
      });
      expect(ok, p.slug).toContain(p.detail.fromPrice);
    }
  });
});

describe("quantityText", () => {
  it("multiplies pack units instead of gluing the digits together", () => {
    expect(quantityText("1타", 700)).toBe("700타");
    expect(quantityText("1,000건", 3)).toBe("3,000건");
    expect(quantityText("200명", 2)).toBe("400명");
    expect(quantityText("월 1회", 2)).toBe("2");
  });
});
