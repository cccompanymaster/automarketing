import { describe, expect, it } from "vitest";
import { depositLabel, depositReason } from "@/lib/bankAuto";
import { parseNotification } from "../../../supabase/functions/bank-deposit/parse";

// The first case is the real 케이뱅크 layout (seen 2026-12-26, details replaced);
// the others are plausible variants in case the app changes its wording.
describe("bank notification parsing", () => {
  it.each([
    "케이뱅크입금 110,000원\n박찬철27 | 사장님통장(1234)\n잔액 1,234,000원",
    "입금 110,000원\n박찬철27\n잔액 1,234,567원",
    "[케이뱅크] 입출금 알림\n박찬철27님이 110,000원을 입금했어요.",
    "케이뱅크 입금 110,000원 | 박찬철27 | 내 통장(7838) | 출금가능액 5,000,000원",
    "입금 110000원 박찬철27",
  ])("reads the amount and the depositor code: %s", (raw) => {
    const r = parseNotification(raw);
    expect(r).toMatchObject({ kind: "deposit", amount: 110_000 });
    expect(r.tokens).toContain("박찬철27");
  });

  it.each([
    "출금 110,000원 홍길동 잔액 5,000원",
    "체크카드 승인 12,000원 스타벅스",
    "110,000원 이체 예정이에요",
    "새로운 소식이 도착했어요",
  ])("ignores anything that isn't an incoming transfer: %s", (raw) => {
    expect(parseNotification(raw).kind).toBe("ignore");
  });

  it.each([
    ["cancelled deposit", "입금 취소 110,000원 박찬철27"],
    ["two amounts", "입금 1원 110,000원 박찬철27"],
    ["fake amount in the sender name", "입금 박찬철27 110,000원 잔액 1원 잔액 900,000원"],
    ["amount without 원", "입금 5만 박찬철27"],
    ["no 입금 wording", "박찬철27 110,000원"],
  ])("never treats %s as a deposit", (_, raw) => {
    expect(parseNotification(raw)).toMatchObject({ kind: "unclear", amount: null });
  });
});

describe("deposit wording for the owner", () => {
  it("says how much is missing when only the VAT was left out", () => {
    const d = { status: "unmatched", reason: "amount_mismatch", amount: 10_000, requestAmount: 11_000 } as const;
    expect(depositLabel(d)).toBe("금액이 달라요");
    expect(depositReason(d)).toContain("11,000원보다 1,000원 적게");
  });
});
