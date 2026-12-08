import { describe, expect, it } from "vitest";
import { adminChargeBonuses, adminGrantChargeBonus, bonusFor, validateBonus } from "@/lib/chargeBonus";

describe("charge bonus", () => {
  it("computes a rate of the charge rounded down to 100", () => {
    expect(bonusFor(100_000, 0.05)).toBe(5_000);
    expect(bonusFor(33_000, 0.03)).toBe(900);
    expect(bonusFor(1_000, 0.05)).toBe(100);
  });

  it("validates the amount", () => {
    expect(validateBonus(0)).not.toBeNull();
    expect(validateBonus(1.5)).not.toBeNull();
    expect(validateBonus(1_000_001)).not.toBeNull();
    expect(validateBonus(5_000)).toBeNull();
  });

  it("grants once per charge in demo mode", async () => {
    await adminGrantChargeBonus("chg_x", 3_000, "");
    await expect(adminGrantChargeBonus("chg_x", 3_000, "")).rejects.toThrow("이미");
    expect((await adminChargeBonuses()).get("chg_x")?.amount).toBe(3_000);
  });
});
