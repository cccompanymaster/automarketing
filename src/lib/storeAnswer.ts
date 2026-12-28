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

// Questions to resolve before ordering. These are checks, not delivery guarantees.
export const beforeOrder: Record<string, string> = {
  "blog-guarantee": "키워드별 대상 검색 영역과 순위 측정 시각을 정하세요. 기준에 미달했을 때의 재작업·환불 조건도 주문 전에 확인하세요.",
  "blog-deploy": "원고 작성과 발행을 나눠 비교하세요. 사진 사용 권한과 게시 유지 기간, 삭제 시 처리 기준도 확인하세요.",
  "blog-influencer": "채널의 주 독자와 고객층이 맞는지 확인하세요. 원고료·제품 제공 사실을 어디에 어떻게 밝힐지도 정해 두세요.",
  "blog-neighbor": "서로이웃 추가와 이웃 추가 모두 작업할 네이버 계정 정보가 필요해요. 비밀번호는 주문서의 ‘네이버 비밀번호’ 칸에만 입력하세요. 인증번호는 입력하거나 보내지 마세요.",
  "blog-write": "원고만 필요한지 발행까지 필요한지 구분하세요. 목표 키워드와 직접 찍은 사진, 꼭 담을 매장 정보를 정리하면 수정 범위를 정하기 쉬워요.",
  "place-reward": "집행량과 실제 예약 증가를 구분하세요. 플랫폼 정책과 무효 처리 가능성을 먼저 확인하고 집행 전후의 예약 건수를 비교하세요.",
  "place-basics": "지도에서 주소·영업시간·예약 링크부터 대조하세요. 리뷰는 실제 이용 경험과 플랫폼의 작성 기준에 맞는지 확인하세요.",
  commerce: "상품 페이지 주소와 주력 옵션, 재고를 확인하세요. 방문 수와 구매 전환율을 따로 기록하면 유입 이후의 문제도 찾을 수 있어요.",
  "cafe-post": "카페별 홍보 허용 게시판과 광고 표기 규칙을 먼저 확인하세요. 같은 글의 반복 등록이 허용되는지도 살펴보세요.",
  "cafe-partnership": "제휴할 지역과 기간, 고정 게시 여부를 구분하세요. 운영진 승인과 제휴 종료 후 게시물 유지 조건을 먼저 확인하세요.",
  "ai-aeo": "고객이 자주 묻는 질문과 답의 근거가 되는 공개 페이지를 준비하세요. 답변에 인용된 출처와 실제 문구를 함께 확인하세요.",
  instagram: "대상 게시물 링크를 준비하고 저장·프로필 방문·문의 중 어떤 지표로 성과를 볼지 정하세요.",
  youtube: "채널 전체와 특정 영상 중 어디를 홍보할지 정하세요. 조회수와 시청 지속 시간을 함께 비교하세요.",
  "kakaomap-trend": "매장 위치와 검색어, 측정 지역을 먼저 정하세요. 순위 확인 시간과 미달 일수 계산 방법을 함께 확인하세요.",
  "kakaomap-review": "정확한 매장 핀과 주소를 대조하세요. 지도 방문 수와 실제 방문 후기를 구분하고 플랫폼의 후기 작성 기준을 확인하세요.",
  "daangn-reaction": "비즈프로필과 소식 중 대상 링크를 정하세요. 기존 단골 수를 기록해 두고 문의 증가와 나눠서 보세요.",
  "daangn-review": "고객이 실제로 이용한 서비스와 응대 과정을 확인하세요. 후기 작성과 채팅 문의를 별도 지표로 관리하세요.",
  "daangn-content": "노출할 동네와 대표 사진, 소식의 혜택 기간을 준비하세요. 콘텐츠 제작비와 광고 집행비가 각각 얼마인지 확인하세요.",
  "daangn-project": "한 달에 필요한 소식 수와 채팅 응대 담당자를 정하세요. 등급별 작업 횟수와 리포트 항목을 대조하세요.",
  press: "배포 희망일과 회사 소개, 수치의 근거 자료를 준비하세요. 송출 매체와 게재 여부, 정정 절차도 미리 확인하세요.",
  homepage: "필요한 메뉴와 첫 화면에 넣을 사진, 문의를 받을 방법을 정하세요. 도메인 보유 여부와 호스팅 갱신 비용, 오픈 후 수정 범위도 확인하세요.",
};
