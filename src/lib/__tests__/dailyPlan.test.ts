import { describe, expect, it } from "vitest";
import { PRICING, displayPrice, minOrderKrw, minOrderLabel, quantityText, type PricingItem } from "@/lib/pricing";
import { catalogRows } from "@/lib/catalogSql";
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

describe("quantityText", () => {
  it("multiplies pack units instead of gluing the digits together", () => {
    expect(quantityText("1타", 700)).toBe("700타");
    expect(quantityText("1,000건", 3)).toBe("3,000건");
    expect(quantityText("200명", 2)).toBe("400명");
    expect(quantityText("월 1회", 2)).toBe("2");
  });
});
