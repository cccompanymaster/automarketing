// Reads one bank-app notification. Pure, so the unit tests can cover it
// (src/lib/__tests__/bankDepositParse.test.ts).
//
// It fails closed: anything that isn't plainly "one deposit of one amount" is
// "unclear" (recorded for the owner to look at) or "ignore", never "deposit".

export type ParsedNotification =
  | { kind: "deposit"; amount: number; tokens: string[] }
  | { kind: "unclear"; amount: null; tokens: string[] }
  | { kind: "ignore"; amount: null; tokens: string[] };

// Words that mean the money did not simply arrive.
const NOT_A_DEPOSIT = /출금|결제|승인|취소|반환|환불|예정|실패|거절|대출|이자|이벤트|혜택|광고|쿠폰/;
// Amounts right after these are not the transferred amount.
const OTHER_AMOUNT = /(잔액|잔고|누적|한도|수수료)\s*[:：]?\s*$/;

export function parseNotification(raw: string): ParsedNotification {
  const text = raw
    .normalize("NFKC")
    .replace(/[\u200b-\u200d\u2060\ufeff]/g, "")
    // "입출금 알림" is a title and "출금가능액" is a balance line, not a withdrawal.
    .replace(/입출금/g, " ")
    .replace(/출금\s*가능\s*(금액|잔액|액)?/g, " 잔액 ");

  const tokens = [
    ...new Set(
      text
        .split(/[^가-힣A-Za-z0-9]+/)
        .flatMap((t) => [t, t.replace(/님(이|께서|의|으로부터)?$/, "")])
        .filter((t) => t.length >= 2),
    ),
  ].slice(0, 60);

  const amounts = new Set<number>();
  const others: number[] = [];
  for (const m of text.matchAll(/(\d{1,3}(?:,\d{3})+|\d+)\s*원/g)) {
    const n = Number(m[1].replace(/,/g, ""));
    if (OTHER_AMOUNT.test(text.slice(Math.max(0, m.index - 10), m.index))) others.push(n);
    else if (Number.isSafeInteger(n) && n > 0) amounts.add(n);
  }
  const arrived = text.includes("입금");
  // Keep "입금 … 5만" style wording visible to the owner instead of dropping it.
  if (amounts.size === 0) return arrived && /\d/.test(text) ? { kind: "unclear", amount: null, tokens } : { kind: "ignore", amount: null, tokens: [] };

  if (NOT_A_DEPOSIT.test(text)) return arrived ? { kind: "unclear", amount: null, tokens } : { kind: "ignore", amount: null, tokens: [] };
  if (!arrived || amounts.size !== 1) return { kind: "unclear", amount: null, tokens };
  const amount = [...amounts][0];
  // The sender writes their own display name, e.g. "110,000원 잔액", to pass a
  // 1원 transfer off as 110,000원. A balance is never below the deposit itself.
  if (others.some((n) => n < amount)) return { kind: "unclear", amount: null, tokens };
  return { kind: "deposit", amount, tokens };
}
