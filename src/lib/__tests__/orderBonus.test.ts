import { describe, expect, it } from "vitest";
import { adminGrantOrderBonus, adminOrderBonuses, suggestedBonus, validateBonus } from "@/lib/orderBonus";

describe("order bonus", () => {
  it("suggests 5% rounded down to 100", () => {
    expect(suggestedBonus(30_000)).toBe(1_500);
    expect(suggestedBonus(149_000)).toBe(7_400);
    expect(suggestedBonus(1_000)).toBe(100);
  });

  it("validates the amount", () => {
    expect(validateBonus(0)).not.toBeNull();
    expect(validateBonus(1.5)).not.toBeNull();
    expect(validateBonus(1_000_001)).not.toBeNull();
    expect(validateBonus(5_000)).toBeNull();
  });

  it("grants once per order in demo mode", async () => {
    await adminGrantOrderBonus("ord_x", 3_000, "");
    await expect(adminGrantOrderBonus("ord_x", 3_000, "")).rejects.toThrow("이미");
    expect((await adminOrderBonuses()).get("ord_x")?.amount).toBe(3_000);
  });
});
