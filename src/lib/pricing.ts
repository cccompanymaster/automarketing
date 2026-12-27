// Detailed product price list shown in the logged-in area (/pricing).
// Single source of truth so the upcoming payment/checkout flow can read the
// same catalog. All prices are reference values.
// TODO(payment): wire each item to the real billing API (payments.ts).

import type { ProductSlug } from "@/lib/products";

export interface PricingItem {
  name: string;
  /** Display price, e.g. "30,000원 ~" or "별도 문의". */
  price: string;
  /** Per-unit suffix, e.g. "1타당", "1건". */
  unit?: string;
  /** Extra conditions shown under the item name. */
  note?: string;
  /** Requires a quote / inquiry rather than a fixed price. */
  inquiry?: boolean;
  /**
   * Orderable price in KRW (1원=1캐시). For unit items this is the per-unit
   * price (quantity chosen at order time). Absent => quote/inquiry only.
   */
  amountKrw?: number;
  /** Smallest orderable quantity in `unit`s (default 1). */
  minQty?: number;
  /** Quantity step in `unit`s, e.g. 100 for "일 100타 단위" (default 1). */
  step?: number;
  /** Store badge on the product card. */
  badge?: "인기" | "추천" | "신규";
  /**
   * Ordered as hits per day × days: per day uses minQty/step, days come in
   * multiples of dayStep, and the order quantity is their product.
   */
  daily?: { dayStep: number };
  /**
   * The ordered quantity is spread over a period the member picks, in multiples
   * of this many days. Does not change the quantity or the price.
   */
  spreadDays?: number;
}

/** `n` units in words: 3 × "1타" → "3타", 2 × "200명" → "400명". */
export function quantityText(unit: string | undefined, n: number): string {
  const m = unit?.match(/^([\d,]+)(.+)$/);
  return m ? `${(Number(m[1].replace(/,/g, "")) * n).toLocaleString("ko-KR")}${m[2]}` : n.toLocaleString("ko-KR");
}

export interface PricingGroup {
  key: string;
  icon: string;
  title: string;
  description: string;
  items: PricingItem[];
}

/**
 * Numeric value for ascending price sort. Orderable items use their KRW amount;
 * ranges ("30,000원 ~") use the leading number; quote/준비중 items (no number)
 * sort to the end.
 */
export function priceSortValue(item: PricingItem): number {
  if (item.amountKrw != null) return item.amountKrw / packSize(item);
  const m = item.price.replace(/,/g, "").match(/\d+/);
  return m ? Number(m[0]) : Number.POSITIVE_INFINITY;
}

/**
 * How many pieces one ordered unit holds: "1,000건" → 1000, "1타" → 1. Only
 * counted units are bundles; "60일" is a package and keeps its own price.
 */
export function packSize(item: PricingItem): number {
  const n = Number(item.unit?.match(/^([\d,]+)[건명회개타]$/)?.[1].replace(/,/g, "") ?? 1);
  // A price that doesn't divide evenly is shown per bundle rather than rounded.
  return item.amountKrw != null && item.amountKrw % n === 0 ? n : 1;
}

/** Normalized price for display — keeps every row's price rendered the same way. */
export interface DisplayPrice {
  /** "1,500원" · "견적" · "준비 중" */
  main: string;
  /** True when the amount is a starting price (shows a "부터" tag). */
  from: boolean;
  /** Per-unit suffix ("1건", "1타" …); bundles are shown per single piece. */
  unit?: string;
  /** The amount in `main` as a number (order rows only). */
  amount?: number;
  kind: "order" | "quote" | "soon";
}

export function displayPrice(item: PricingItem): DisplayPrice {
  const soon = item.price.includes("준비");
  const from = item.price.includes("~");
  if (soon) return { main: "준비 중", from: false, unit: item.unit, kind: "soon" };
  if (item.amountKrw != null && !item.inquiry) {
    const pack = packSize(item);
    const amount = item.amountKrw / pack;
    return {
      main: `${amount.toLocaleString("ko-KR")}원`,
      amount,
      from,
      unit: pack > 1 ? item.unit?.replace(/^[\d,]+/, "1") : item.unit,
      kind: "order",
    };
  }
  return { main: "견적", from: false, unit: item.unit, kind: "quote" };
}

/**
 * Smallest amount (KRW = cash) one order of this row can cost: unit price ×
 * minimum quantity. Undefined for quote-only rows.
 */
export function minOrderKrw(item: PricingItem): number | undefined {
  if (item.amountKrw == null || item.inquiry) return undefined;
  return item.amountKrw * (item.minQty ?? 1) * (item.daily?.dayStep ?? 1);
}

/**
 * How much one order takes, as a quantity only: "하루 100타 · 7일 단위", "최소 50건",
 * "1,000건 단위" for bundles.
 * Shown next to the unit price, which is the only amount listed before the
 * order window; the multiplied total appears there.
 */
export function minOrderLabel(item: PricingItem): string | null {
  if (item.amountKrw == null || item.inquiry) return null;
  if (packSize(item) > 1) return `${item.unit} 단위`;
  if (!item.minQty || item.minQty <= 1) return null;
  const least = quantityText(item.unit, item.minQty);
  return item.daily ? `하루 ${least} · ${item.daily.dayStep}일 단위` : `최소 ${least}`;
}

/** Items sorted by price ascending (non-priced items last, original order kept). */
export function sortedItems(group: PricingGroup): PricingItem[] {
  return [...group.items].sort((a, b) => priceSortValue(a) - priceSortValue(b));
}

export const PRICING: PricingGroup[] = [
  {
    key: "blog",
    icon: "✍️",
    title: "블로그",
    description: "상위노출 보장형부터 최적·준최적 배포, 원고 작성, 이웃 늘리기까지.",
    items: [
      {
        name: "블로그 상위노출 24시간 보장",
        badge: "추천",
        price: "60,000원 ~",
        amountKrw: 60_000,
        note: "통합검색 1페이지 노출 보장형 · 키워드 난이도에 따라 추가 금액 안내",
      },
      {
        name: "블로그 상위노출 25일 보장",
        price: "150,000원 ~",
        amountKrw: 150_000,
        note: "통합검색 1페이지 노출 보장형 · 키워드 난이도에 따라 추가 금액 안내",
      },
      {
        name: "블로그 최적 배포",
        badge: "인기",
        price: "19,900원",
        unit: "1건",
        amountKrw: 19_900,
        note: "병원·법률·금융 카테고리는 아래 전용 상품으로 주문해 주세요",
      },
      {
        name: "블로그 최적 배포 (병원·법률·금융)",
        price: "39,900원",
        unit: "1건",
        amountKrw: 39_900,
      },
      {
        name: "공식 인플루언서 블로그 배포 (준최적)",
        badge: "신규",
        price: "49,900원",
        unit: "1건",
        amountKrw: 49_900,
        note: "네이버 공식 인플루언서 블로그 · 카테고리 지정 시 1건 +20,000원",
      },
      {
        name: "공식 인플루언서 블로그 배포 (최적)",
        price: "99,900원",
        unit: "1건",
        amountKrw: 99_900,
        note: "네이버 공식 인플루언서 블로그 · 카테고리 지정 시 1건 +20,000원",
      },
      {
        name: "플레이스용 준최적 블로그 배포",
        price: "3,000원 ~",
        unit: "1건",
        amountKrw: 3_000,
        note: "플레이스 상위노출과 함께 쓰는 배포용",
      },
      {
        name: "고품질 준최적 블로그 배포",
        price: "10,000원",
        unit: "1건",
        amountKrw: 10_000,
        note: "준최적 4단계 이상 블로그",
      },
      {
        name: "신로직 맞춤 블로그 배포",
        badge: "신규",
        price: "25,000원",
        unit: "1건",
        amountKrw: 25_000,
        note: "이웃 1,000명 이상 · 일 방문자 1,000명 이상 블로그",
      },
      { name: "블로그 실명 배포", badge: "인기", price: "1,200원", unit: "1건", amountKrw: 1_200 },
      {
        name: "블로그용 원고 작성",
        price: "500원",
        unit: "1건",
        amountKrw: 500,
        note: "업종별 맞춤 발행용 원고",
      },
      {
        name: "블로그 서로이웃 추가",
        price: "100원",
        unit: "1명",
        amountKrw: 100,
        minQty: 50,
        note: "계정 정보 공유 필수 · 클린 IP로 진행, 어뷰징 없음",
      },
      {
        name: "블로그 이웃 추가",
        price: "30,000원",
        unit: "200명",
        amountKrw: 30_000,
        note: "국내 실사용자 기반 · 일별 분산 진행",
      },
    ],
  },
  {
    key: "place",
    icon: "📍",
    title: "플레이스 상위노출",
    description: "리워드 3종을 상황에 맞게 섞고, 리뷰·SEO 세팅으로 기본기를 채웁니다.",
    items: [
      {
        name: "일반형 리워드",
        badge: "인기",
        price: "25원",
        unit: "1타",
        amountKrw: 25,
        minQty: 100,
        step: 100,
        daily: { dayStep: 7 },
        note: "1페이지 목표 시 키워드 검색량의 3배 수량 권장",
      },
      {
        name: "압축형 미션 리워드",
        badge: "추천",
        price: "55원",
        unit: "1타",
        amountKrw: 55,
        minQty: 100,
        step: 100,
        daily: { dayStep: 7 },
        note: "길찾기 등 실제 방문 의도 미션 수행 · 마케팅방주 자체 개발",
      },
      {
        name: "고순도 체류형 트래픽",
        price: "99원",
        unit: "1타",
        amountKrw: 99,
        minQty: 100,
        step: 100,
        daily: { dayStep: 7 },
        note: "인원별 참여 제한으로 순도를 높인 트래픽",
      },
      { name: "플레이스 영수증 리뷰", price: "1,000원", unit: "1건", amountKrw: 1_000 },
      {
        name: "플레이스 메타데이터 기반 SEO 전문 세팅",
        price: "50,000원",
        amountKrw: 50_000,
        note: "1회 세팅",
      },
    ],
  },
  {
    key: "commerce",
    icon: "🛒",
    title: "커머스 상위노출",
    description: "네이버 쇼핑·C사 상품 순위를 끌어올리는 리워드·트래픽 상품.",
    items: [
      {
        name: "쇼핑 리워드",
        price: "준비 중",
        note: "단가 협의 예정",
      },
      {
        name: "C사 가구매",
        price: "1,500원",
        unit: "1건",
        amountKrw: 1_500,
        note: "실구매 리워드 진행 · 증빙처리 가능!",
      },
      {
        name: "C사 가구매 (택배대행 포함)",
        price: "2,000원",
        unit: "1건",
        amountKrw: 2_000,
        note: "실제 택배 발송 대행까지 포함 · 증빙처리 가능!",
      },
      {
        name: "C사 상위노출 트래픽",
        price: "별도 문의",
        inquiry: true,
      },
    ],
  },
  {
    key: "cafe",
    icon: "💬",
    title: "카페 홍보",
    description: "지역 맘카페·커뮤니티 카페에 배포형·노출용 게시글을 발행합니다.",
    items: [
      {
        name: "카페 배포형 게시글 발행",
        badge: "인기",
        price: "10,000원",
        unit: "1건",
        amountKrw: 10_000,
        note: "여러 카페에 널리 배포하는 기본 상품 · 원고가 없으면 원고 작성 대행을 함께 주문해 주세요",
      },
      {
        name: "카페 노출용 게시글 발행",
        price: "20,000원",
        unit: "1건",
        amountKrw: 20_000,
        note: "검색 노출을 노리는 게시글 · 원고가 없으면 원고 작성 대행을 함께 주문해 주세요",
      },
      {
        name: "카페 원고 작성 대행",
        price: "5,000원",
        unit: "1건",
        amountKrw: 5_000,
        note: "게시글 발행용 원고를 대신 써 드려요",
      },
      {
        name: "카페 공식 제휴 마케팅",
        price: "카페별 견적",
        inquiry: true,
        note: "카페 배너 · 브랜드명 계정 활용 등",
      },
    ],
  },
  {
    key: "ai",
    icon: "✨",
    title: "AI 인용·인플루언서",
    description: "생성형 AI 답변에 인용되도록 최적화하고, 사장님을 전문가로 포지셔닝합니다.",
    items: [
      {
        name: "AI 검색 최적화(AEO) 기본 세팅",
        price: "150,000원",
        unit: "1회",
        amountKrw: 150_000,
        note: "프로필·FAQ·콘텐츠 구조 정비 (1회 세팅)",
      },
      {
        name: "AI 인용 모니터링 리포트",
        price: "30,000원",
        unit: "월 1회",
        amountKrw: 30_000,
        note: "주요 질문별 인용 현황·변화 리포트",
      },
      {
        name: "전문가 칼럼·인터뷰 콘텐츠",
        price: "50,000원",
        unit: "1건",
        amountKrw: 50_000,
      },
      {
        name: "인플루언서 성장 패키지",
        price: "채널·목표별 견적",
        inquiry: true,
        note: "SNS 브랜딩 + 콘텐츠 + AI 인용 최적화 통합",
      },
    ],
  },
  {
    key: "sns",
    icon: "📸",
    title: "SNS 채널",
    description: "인스타그램·유튜브 반응을 항목별로 채웁니다. 계정 로그인 정보는 받지 않아요.",
    items: [
      {
        name: "인스타 게시물 좋아요",
        price: "5,000원 ~",
        unit: "50건",
        amountKrw: 5_000,
      },
      {
        name: "인스타 팔로워",
        price: "15,000원 ~",
        unit: "100명",
        amountKrw: 15_000,
        note: "국내 실사용자 기반",
      },
      {
        name: "인스타 댓글·저장 등",
        price: "항목별 견적",
        inquiry: true,
      },
      {
        name: "유튜브 조회수",
        price: "10,000원 ~",
        unit: "1,000회",
        amountKrw: 10_000,
      },
      {
        name: "유튜브 구독자",
        price: "60,000원 ~",
        unit: "200명",
        amountKrw: 60_000,
      },
      {
        name: "유튜브 좋아요·재생시간 등",
        price: "항목별 견적",
        inquiry: true,
      },
    ],
  },
  {
    key: "kakaomap",
    icon: "🗺️",
    title: "카카오맵",
    description: "카카오맵 리뷰·트래픽으로 평판과 지도 노출을 강화합니다.",
    items: [
      {
        name: "트렌드랭킹 1~6위 보장 (일)",
        price: "10,000원",
        unit: "1일",
        amountKrw: 10_000,
        note: "카카오맵 ‘트렌드 랭킹’ 맛집 탭 1~6위 노출 보장 · 미달성일은 보장 일수에서 제외",
      },
      {
        name: "트렌드랭킹 1~6위 보장 (월)",
        price: "300,000원",
        unit: "1개월",
        amountKrw: 300_000,
        note: "월 보장 패키지 (일 10,000원 기준)",
      },
      {
        name: "카카오맵 트래픽",
        price: "10,000원 ~",
        unit: "1,000건",
        amountKrw: 10_000,
        spreadDays: 7,
        note: "주문한 수량을 고른 기간(7일 단위) 동안 나눠 진행",
      },
      {
        name: "카카오맵 별점 리뷰",
        price: "18,000원 ~",
        unit: "10건",
        amountKrw: 18_000,
      },
      {
        name: "카카오맵 내용 리뷰",
        price: "90,000원 ~",
        unit: "30건",
        amountKrw: 90_000,
        note: "메뉴·서비스 키워드 반영",
      },
    ],
  },
  {
    key: "daangn",
    icon: "🥕",
    title: "당근 비즈프로필",
    description: "단골·찜·후기·동네생활 바이럴까지 건당 단가로. 프로젝트는 관리 기간 포함 패키지입니다.",
    items: [
      { name: "비즈프로필 단골 추가", price: "500원", unit: "1건", amountKrw: 500, minQty: 50 },
      { name: "비즈프로필 하트 찜", price: "500원", unit: "1건", amountKrw: 500, minQty: 50 },
      { name: "소식글 관심", price: "500원", unit: "1건", amountKrw: 500, minQty: 50 },
      { name: "비즈프로필 일반 후기", price: "5,000원", unit: "1건", amountKrw: 5_000, minQty: 5 },
      { name: "소식글 채팅 문의", price: "5,000원", unit: "1건", amountKrw: 5_000, minQty: 5 },
      { name: "비즈프로필 포토 후기", price: "6,000원", unit: "1건", amountKrw: 6_000, minQty: 5 },
      { name: "동네생활 게시글 (바이럴)", price: "20,000원", unit: "1건", amountKrw: 20_000, minQty: 5 },
      { name: "스토리(숏폼) 영상 제작", price: "75,000원", unit: "1건", amountKrw: 75_000, minQty: 2 },
      { name: "업체로고 이미지", price: "50,000원", inquiry: true, note: "별도 문의" },
      { name: "가격표 이미지", price: "50,000원", inquiry: true, note: "별도 문의" },
      { name: "전문가모드 광고세팅", price: "100,000원", inquiry: true, note: "별도 문의" },
      {
        name: "비즈프로필·광고계정 세팅",
        price: "견적 문의",
        inquiry: true,
        note: "비즈프로필 개설·정보 세팅, 당근 광고계정 생성·연결",
      },
      {
        name: "프로젝트 A (30일 관리)",
        price: "150,000원",
        unit: "1개월",
        amountKrw: 150_000,
        note: "후기 5 · 동네생활 게시글 1 · 소식글 관심 50 · 단골맺기 100 · 찜하기 100",
      },
      {
        name: "프로젝트 B (30일 관리)",
        price: "250,000원",
        unit: "1개월",
        amountKrw: 250_000,
        note: "후기 7 · 게시글 3 · 관심 100 · 단골 200 · 찜 200",
      },
      {
        name: "프로젝트 C (30일 관리)",
        price: "500,000원",
        unit: "1개월",
        amountKrw: 500_000,
        note: "후기 10 · 게시글 10 · 관심 200 · 단골 500 · 찜 500",
      },
      {
        name: "프로젝트 D (60일 관리)",
        price: "1,000,000원",
        unit: "60일",
        amountKrw: 1_000_000,
        note: "후기 22 · 게시글 22 · 관심 400 · 단골 1,000 · 찜 1,000 + 숏폼 1건 + 로고·가격표 이미지 무료",
      },
      {
        name: "프로젝트 S (6개월 관리)",
        price: "3,000,000원",
        unit: "6개월",
        amountKrw: 3_000_000,
        note: "후기 200 · 게시글 100 · 관심 600 · 단골 5,000 · 찜 5,000 + 숏폼 3건 + 로고·가격표 무료 · 완료 시 동네업체 키워드 10위권 미달이면 추가 작업",
      },
    ],
  },
  {
    key: "press",
    icon: "📰",
    title: "언론홍보",
    description: "원하는 매체를 골라 보도자료를 송출합니다. 매체·단가는 상세 페이지 참고.",
    items: [
      {
        name: "보도자료 언론 송출 (일반)",
        price: "50,000원 ~",
        unit: "1건",
        amountKrw: 50_000,
        note: "일반 카테고리 최저 단가 기준 결제 · 매체 확정 후 차액 별도 안내 · 업종별 단가는 언론보도 페이지 참고",
      },
      {
        name: "원고 대필",
        price: "10,000원",
        amountKrw: 10_000,
        note: "보도자료 원고 대신 작성",
      },
      {
        name: "이미지 제작",
        price: "10,000원",
        amountKrw: 10_000,
        note: "기사 대표 이미지 제작",
      },
      {
        name: "원고 대필 + 이미지 제작",
        price: "15,000원",
        amountKrw: 15_000,
        note: "원고·이미지 묶음 옵션",
      },
    ],
  },
  {
    key: "web",
    icon: "🖥️",
    title: "홈페이지 제작",
    description: "가게·회사 반응형 홈페이지를 제작합니다. 모바일·기본 SEO·1년 호스팅 포함.",
    items: [
      {
        name: "반응형 홈페이지 제작 (퀄리티형)",
        price: "149,000원",
        unit: "1건",
        amountKrw: 149_000,
        note: "공급가 149,000원 · 부가세 14,900원 · 해당 금액 전액 충전 시 163,900원 결제. 모바일 반응형·기본 SEO·1년 호스팅·1년 텍스트 수정 무제한 포함 · 약 7일 오픈 · 팝업배너·대규모 수정은 별도",
      },
      {
        name: "로고 제작 (심플)",
        price: "50,000원",
        unit: "1건",
        amountKrw: 50_000,
        note: "홈페이지·간판·SNS에 쓰는 심플 로고",
      },
    ],
  },
];

// --- Per-product rows (service detail "바로 주문하기") -----------------------

/**
 * Which price rows belong to each product's detail page, as
 * (group key, row names). Omit names to take the whole group. Products not
 * listed here (e.g. experience, consulting) are quote-only.
 */
const PRODUCT_ROWS: Partial<Record<ProductSlug, { group: string; names?: string[] }[]>> = {
  place: [{ group: "place" }],
  kakaomap: [{ group: "kakaomap" }],
  blog: [
    {
      group: "blog",
      names: [
        "블로그 상위노출 24시간 보장",
        "블로그 상위노출 25일 보장",
        "블로그 최적 배포",
        "블로그 최적 배포 (병원·법률·금융)",
        "공식 인플루언서 블로그 배포 (준최적)",
        "공식 인플루언서 블로그 배포 (최적)",
        "플레이스용 준최적 블로그 배포",
        "고품질 준최적 블로그 배포",
        "신로직 맞춤 블로그 배포",
        "블로그 실명 배포",
        "블로그용 원고 작성",
      ],
    },
  ],
  "blog-neighbor": [{ group: "blog", names: ["블로그 서로이웃 추가", "블로그 이웃 추가"] }],
  "ai-influencer": [{ group: "ai" }],
  shopping: [{ group: "commerce" }],
  cafe: [{ group: "cafe" }],
  instagram: [{ group: "sns", names: ["인스타 게시물 좋아요", "인스타 팔로워", "인스타 댓글·저장 등"] }],
  youtube: [{ group: "sns", names: ["유튜브 조회수", "유튜브 구독자", "유튜브 좋아요·재생시간 등"] }],
  daangn: [{ group: "daangn" }],
  press: [{ group: "press" }],
};

/** A product's price rows, cheapest first. Pass live (sheet-merged) groups when available. */
export function productPricingItems(slug: ProductSlug, groups: PricingGroup[] = PRICING): PricingItem[] {
  const picks = PRODUCT_ROWS[slug];
  if (!picks) return [];
  const items = picks.flatMap(({ group, names }) => {
    const g = groups.find((x) => x.key === group);
    if (!g) return [];
    return names ? g.items.filter((it) => names.includes(it.name)) : g.items;
  });
  return sortedItems({ key: slug, icon: "", title: "", description: "", items });
}
