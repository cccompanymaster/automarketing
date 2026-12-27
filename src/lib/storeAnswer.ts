import { displayPrice, minOrderKrw, packSize, quantityText } from "./pricing";
import { MAX_CHARGE_CASH, MIN_CHARGE_CASH, paymentForCash } from "./cash";
import { productFrom, type StoreProduct } from "./store";

const won = (amount: number) => `${amount.toLocaleString("ko-KR")}원`;

// A cheaper add-on (for example a logo) is not the headline product's starting price.
export function storeAnswer(product: StoreProduct) {
  const lead = productFrom(product);
  const price = displayPrice(lead);
  const min = minOrderKrw(lead);
  const minimum = price.kind === "order" ? min : undefined;
  let answer = `${lead.name} 비용은 요청 내용을 확인한 뒤 안내합니다.`;
  if (price.kind === "soon") answer = `${lead.name} 상품은 현재 주문 준비 중입니다.`;
  if (minimum != null) {
    const unit = price.unit ? `${price.unit} 기준 ` : "";
    const end = price.from ? "부터입니다" : "입니다";
    // Only the unit price is quoted; a minimum is stated as a quantity.
    const pack = packSize(lead) > 1;
    const least = pack || (lead.minQty && lead.minQty > 1) ? quantityText(lead.unit, lead.minQty ?? 1) : "";
    const order = !least ? "" : pack ? ` ${least} 단위로 주문합니다.` : lead.daily ? ` 하루 ${least}, ${lead.daily.dayStep}일 단위로 주문합니다.` : ` 최소 ${least}부터 주문합니다.`;
    const charge = !least && !price.from && minimum >= MIN_CHARGE_CASH && minimum <= MAX_CHARGE_CASH && minimum % 10 === 0
      ? ` 잔액 없이 이 금액을 전액 충전하면 부가세 포함 ${won(paymentForCash(minimum))}을 결제합니다.` : "";
    answer = `${lead.name} 공급가는 ${unit}${price.main}${end}.${order}${charge}`;
  }
  return { minimum, answer };
}

export const readingGuide: Record<string, [string, string]> = {
  "blog-guarantee": ["blog-top-exposure-guarantee", "블로그 노출 상품의 계약 조건 확인하기"],
  "blog-deploy": ["experience-vs-blog-deploy", "체험단과 블로그 배포의 차이"],
  "blog-influencer": ["sponsored-post-disclosure", "협찬 사실을 표시하는 방법"],
  "blog-neighbor": ["blog-neighbor-growth", "블로그 이웃을 늘릴 때 확인할 점"],
  "blog-write": ["content-writing-cost", "원고 작성 비용 비교하기"],
  "place-reward": ["marketing-contract-checklist", "계약 전 확인할 항목"],
  "place-basics": ["smartplace-keyword-setup", "플레이스 대표 키워드 고르는 법"],
  commerce: ["product-detail-page-guide", "상품 상세 페이지 구성하기"],
  "cafe-post": ["cafe-post-writing-guide", "카페 게시글 작성 전 확인할 점"],
  "cafe-partnership": ["mom-cafe-marketing-guide", "지역 카페 마케팅 준비하기"],
  "ai-aeo": ["ai-search-citation", "AI 답변에 인용될 정보 정리하기"],
  instagram: ["instagram-formats-guide", "인스타그램 콘텐츠 형식 비교"],
  youtube: ["store-youtube-channel", "매장 유튜브 채널 시작하기"],
  "kakaomap-trend": ["kakaomap-store-registration", "카카오맵 매장 정보 등록하기"],
  "kakaomap-review": ["review-event-rules", "리뷰 운영 전 확인할 기준"],
  "daangn-reaction": ["daangn-bizprofile-marketing", "당근 비즈프로필 운영하기"],
  "daangn-review": ["honest-review-growth", "실제 방문 후기를 모으는 법"],
  "daangn-content": ["shortform-video-guide", "짧은 홍보 영상 준비하기"],
  "daangn-project": ["local-keyword-guide", "지역 고객의 검색어 찾기"],
  press: ["press-release-cost", "보도자료 송출 비용 비교"],
  homepage: ["homepage-prep-checklist", "제작에 필요한 메뉴·사진·도메인 확인하기"],
};
