import { describe, expect, it } from "vitest";
import { PRICING, TRAFFIC_WEEKLY_FROM, dailyPlan, type PricingItem } from "@/lib/pricing";
import { catalogRows } from "@/lib/catalogSql";

const item = (name: string): PricingItem => {
  const found = PRICING.flatMap((g) => g.items).find((i) => i.name === name);
  if (!found) throw new Error(name);
  return found;
};
const switchAt = Date.parse(`${TRAFFIC_WEEKLY_FROM}T00:00:00+09:00`);

describe("place traffic: hits/day × 7-day periods", () => {
  const names = ["일반형 리워드", "압축형 미션 리워드", "고순도 체류형 트래픽"];

  it("switches at midnight KST on the set date", () => {
    for (const n of names) {
      expect(dailyPlan(item(n), switchAt - 1)).toBeNull();
      expect(dailyPlan(item(n), switchAt)).toEqual({ dayStep: 7 });
    }
    expect(TRAFFIC_WEEKLY_FROM).toBe("2026-12-28");
  });

  it("keeps 100 hits/day steps per day", () => {
    for (const n of names) expect([item(n).minQty, item(n).step]).toEqual([100, 100]);
  });

  it("server catalog checks the total: min 700, steps of 700", () => {
    const rows = catalogRows().filter((r) => names.includes(r.name));
    expect(rows).toHaveLength(3);
    for (const r of rows) expect([r.minQty, r.step]).toEqual([700, 700]);
  });

  it("other items are unaffected", () => {
    expect(dailyPlan(item("카카오맵 트래픽"), switchAt)).toBeNull();
  });
});
