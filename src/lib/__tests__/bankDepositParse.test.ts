import { describe, expect, it } from "vitest";
import { parseNotification } from "../../../supabase/functions/bank-deposit/parse";

// The real 케이뱅크 wording isn't known yet, so several plausible layouts are
// covered. Add the real text here once the first notification has arrived.
describe("bank notification parsing", () => {
  it.each([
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
