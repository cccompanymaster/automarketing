import { describe, expect, it } from "vitest";
import { CHAT_FAQS, CHAT_FAQ_CATEGORIES, matchChatFaq } from "@/lib/chatFaq";
import { PRICING } from "@/lib/pricing";

const best = (q: string) => matchChatFaq(q).best?.id ?? null;

describe("chat FAQ", () => {
  it("every entry has an answer, keys and a known category", () => {
    const cats = new Set(CHAT_FAQ_CATEGORIES.map((c) => c.key));
    const ids = new Set<string>();
    for (const f of CHAT_FAQS) {
      expect(f.a.trim().length, f.id).toBeGreaterThan(10);
      expect(f.keys.length, f.id).toBeGreaterThan(0);
      expect(cats.has(f.cat), f.id).toBe(true);
      expect(ids.has(f.id), `duplicate ${f.id}`).toBe(false);
      ids.add(f.id);
    }
  });

  it("has a price answer for every channel, quoting the price list", () => {
    for (const g of PRICING) {
      const f = CHAT_FAQS.find((x) => x.id === `price-${g.key}`);
      expect(f, g.key).toBeDefined();
      for (const it of g.items) expect(f!.a, `${g.key}: ${it.name}`).toContain(it.name);
    }
  });

  it.each([
    ["플레이스 상위노출 비용이 얼마예요?", "price-place"],
    ["블로그 배포 가격 알려주세요", "price-blog"],
    ["당근 얼마에요", "price-daangn"],
    ["캐시 충전은 어떻게 하나요?", "charge"],
    ["환불 되나요?", "cash-refund"],
    ["주문 취소하고 싶어요", "order-cancel"],
    ["무통장 계좌번호 알려주세요", "bank"],
    ["세금계산서 발행 가능한가요", "invoice"],
    ["캐시 유효기간 있나요", "cash-expiry"],
    ["비밀번호 줘야 해요?", "password"],
    ["상담원 연결해주세요", "contact"],
  ])("%s → %s", (q, id) => {
    expect(best(q)).toBe(id);
  });

  it("returns no confident answer for unrelated text", () => {
    expect(best("오늘 날씨 어때")).toBeNull();
    expect(best("ㅎ")).toBeNull();
  });
});

describe("owner interview answers", () => {
  it.each([
    ["상담 몇시까지 해요?", "hours"],
    ["주문하면 언제 시작돼요?", "start-time"],
    ["수량이 부족하게 들어왔어요", "shortfall"],
    ["결과물은 어디서 받아요", "deliverable"],
  ])("%s → %s", (q, id) => {
    expect(matchChatFaq(q).best?.id).toBe(id);
  });
});

describe("owner interview answers (2)", () => {
  it.each([
    ["어떤 상품부터 해야 할까요?", "recommend"],
    ["병원도 진행 가능한가요", "industry"],
    ["대량으로 주문하면 할인돼요?", "bulk"],
    ["주문한 키워드 변경 가능해요?", "change-order"],
    ["가입 전에 상담받을 수 있나요", "consult-free"],
  ])("%s → %s", (q, id) => {
    expect(matchChatFaq(q).best?.id).toBe(id);
  });
});

describe("owner interview answers (3)", () => {
  it.each([
    ["입금했는데 언제 적립돼요?", "deposit-time"],
    ["작업 기간이 며칠이에요?", "duration"],
    ["블로그 글이 삭제됐어요", "post-removed"],
    ["주문하면 언제 시작해요", "start-time"],
  ])("%s → %s", (q, id) => {
    expect(matchChatFaq(q).best?.id).toBe(id);
  });
});

describe("maskQuestion", () => {
  it("hides emails and long numbers", async () => {
    const { maskQuestion } = await import("@/lib/chatMisses");
    expect(maskQuestion("제 번호 010-1234-5678 이고 메일은 a.b@test.co.kr 예요")).toBe("제 번호 [번호] 이고 메일은 [이메일] 예요");
    expect(maskQuestion("계좌 100-300-567838 맞나요")).toBe("계좌 [번호] 맞나요");
    expect(maskQuestion("3만원 이하도 되나요")).toBe("3만원 이하도 되나요");
  });
});

describe("owner interview answers (4)", () => {
  it("배포 글 A/S 기준", () => {
    const m = matchChatFaq("배포한 글 삭제되면 재발행 해주나요");
    expect(m.best?.id).toBe("post-removed");
    expect(m.best?.a).toContain("30일 안에 삭제되면 1회 재발행");
  });
});
