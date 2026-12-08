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

describe("expected questions (Kmong themes + per product)", () => {
  it("has one product answer per product with its steps", async () => {
    const { PRODUCT_LIST } = await import("@/lib/products");
    for (const p of PRODUCT_LIST) {
      const f = CHAT_FAQS.find((x) => x.id === `product-${p.slug}`);
      expect(f, p.slug).toBeDefined();
      for (const st of p.detail.steps) expect(f!.a, p.slug).toContain(st.desc);
    }
  });

  it("quotes real prices (no renamed rows)", () => {
    for (const id of ["guarantee-diff", "optimal-blog", "manuscript", "regulated-blog"]) {
      const f = CHAT_FAQS.find((x) => x.id === id)!;
      expect(f.a, id).not.toContain("별도 문의");
      expect(f.a, id).toMatch(/\d{1,3}(,\d{3})*원/);
    }
  });

  it.each([
    ["24시간 보장이랑 25일 보장 차이가 뭐예요", "guarantee-diff"],
    ["키워드 난이도에 따라 가격 달라지나요", "keyword-difficulty"],
    ["준최적 블로그가 뭔가요", "optimal-blog"],
    ["원고는 제가 써서 드려야 하나요", "manuscript"],
    ["한의원도 블로그 배포 가능한가요", "regulated-blog"],
    ["구매확정 해야 하나요", "approve"],
    ["기자단 모집도 해주시나요", "reporter"],
    ["당근 광고 세팅 해주나요", "daangn-ads"],
    ["견적은 어떻게 받나요", "quote-how"],
    ["유튜브 채널 키우기 어떻게 진행돼요", "product-youtube"],
    ["광고비 환급은 어떻게 진행되나요", "product-refund"],
  ])("%s → %s", (q, id) => {
    expect(matchChatFaq(q).best?.id).toBe(id);
  });
});

describe("expected questions batch 2", () => {
  it.each([
    ["최소 충전 금액이 얼마예요", "charge-limit"],
    ["비회원으로 주문 가능한가요", "guest-order"],
    ["여러 상품 한번에 주문할 수 있나요", "multi-order"],
    ["리워드 몇타 해야 돼요", "reward-qty"],
    ["리워드 했는데 순위가 안 올라요", "reward-no-rank"],
    ["플레이스 리워드 효과 없어요", "reward-no-rank"],
    ["카카오맵 트렌드랭킹 보장 어떻게 돼요", "kakaomap-guarantee"],
    ["챗gpt에 우리 가게 나오게 할 수 있어요?", "aeo"],
    ["광고 표시 빼주실 수 있나요", "ad-label"],
    ["무료 계산기 있나요", "free-tools"],
    ["비밀번호 잊어버렸어요", "password-reset"],
    ["회원 탈퇴하고 싶어요", "withdraw"],
    ["개인정보 어떻게 관리하나요", "privacy"],
  ])("%s → %s", (q, id) => {
    expect(matchChatFaq(q).best?.id).toBe(id);
  });
});
