// Consultation FAQ — what the 상담하기 chat answers on its own, without the AI
// backend. Curated Q&A (grown by interviewing the owner) plus price answers
// generated from the live price list, so prices never drift from /pricing.
// The widget matches typed questions against these with matchChatFaq().

import { COMPANY } from "@/lib/company";
import { ORDER_FAQS, SITE_FAQS } from "@/lib/faq";
import { MAX_CHARGE_CASH, MIN_CHARGE_CASH } from "@/lib/cash";
import { PRICING, displayPrice, minOrderLabel, type PricingGroup } from "@/lib/pricing";
import { PRODUCT_LIST, type Product } from "@/lib/products";

export type ChatFaqCategory = "price" | "product" | "order" | "refund" | "progress" | "account" | "etc";

export const CHAT_FAQ_CATEGORIES: { key: ChatFaqCategory; icon: string; label: string }[] = [
  { key: "price", icon: "💰", label: "상품·가격" },
  { key: "product", icon: "📦", label: "상품별 진행" },
  { key: "order", icon: "🛒", label: "주문·충전" },
  { key: "refund", icon: "↩️", label: "취소·환불" },
  { key: "progress", icon: "📋", label: "진행·결과물" },
  { key: "account", icon: "👤", label: "회원·계정" },
  { key: "etc", icon: "💬", label: "기타" },
];

export interface ChatFaq {
  id: string;
  cat: ChatFaqCategory;
  q: string;
  a: string;
  /** Words a visitor might type for this question (matched after normalising). */
  keys: string[];
  link?: { href: string; label: string };
}

// Words people use for each channel — also how a price question finds its group.
const GROUP_KEYS: Record<string, string[]> = {
  blog: ["블로그", "체험단", "포스팅", "원고", "서로이웃", "이웃"],
  place: ["플레이스", "네이버지도", "지도", "스마트플레이스", "리워드", "트래픽", "영수증리뷰"],
  commerce: ["쇼핑", "스마트스토어", "쿠팡", "커머스", "가구매"],
  cafe: ["카페", "맘카페", "커뮤니티"],
  ai: ["ai", "챗gpt", "aeo", "인플루언서", "ai검색"],
  sns: ["인스타", "인스타그램", "유튜브", "팔로워", "좋아요", "구독자", "조회수"],
  kakaomap: ["카카오맵", "카카오지도", "트렌드랭킹"],
  daangn: ["당근", "당근마켓", "비즈프로필", "동네생활"],
  press: ["보도자료", "언론", "기사", "뉴스"],
  web: ["홈페이지", "웹사이트", "사이트제작", "로고"],
};

const priceLine = (g: PricingGroup) =>
  g.items
    .map((it) => {
      const d = displayPrice(it);
      const price = d.kind === "order" ? `${d.main}${d.unit ? ` / ${d.unit}` : ""}${d.from ? "부터" : ""}` : d.kind === "quote" ? "견적 문의" : "준비 중";
      const min = minOrderLabel(it);
      return `· ${it.name}: ${price}${min ? ` (${min})` : ""}`;
    })
    .join("\n");

/** One price answer per channel, straight from the price list. */
export function priceFaqs(groups: PricingGroup[] = PRICING): ChatFaq[] {
  return groups.map((g) => ({
    id: `price-${g.key}`,
    cat: "price",
    q: `${g.title} 가격이 얼마예요?`,
    a: `${g.title} 상품 단가예요 (부가세 별도).\n${priceLine(g)}\n\n옵션별 설명과 주문은 상품 페이지에서 볼 수 있어요.`,
    keys: [...(GROUP_KEYS[g.key] ?? []), g.title, "가격", "비용", "단가", "얼마"],
    link: { href: `/pricing/?cat=${g.key}`, label: `${g.title} 상품 보기` },
  }));
}

const from = (items: readonly { q: string; a: string }[], q: string) => items.find((x) => x.q === q)?.a ?? "";

/** "19,900원" for a price-list row, straight from PRICING (throws in tests if a row is renamed). */
function priceOf(name: string): string {
  const it = PRICING.flatMap((g) => g.items).find((i) => i.name === name);
  return it?.amountKrw != null ? `${it.amountKrw.toLocaleString("ko-KR")}원` : "별도 문의";
}

/** Hand-written answers. Add here as the owner answers new questions. */
export const CURATED_FAQS: ChatFaq[] = [
  {
    id: "what",
    cat: "etc",
    q: "마케팅방주는 어떤 서비스예요?",
    a: from(SITE_FAQS, "마케팅방주는 어떤 서비스인가요?"),
    keys: ["어떤서비스", "뭐하는", "무슨회사", "마케팅방주", "소개"],
  },
  {
    id: "vs-agency",
    cat: "etc",
    q: "대행사와 뭐가 달라요?",
    a: from(SITE_FAQS, "대행사와 무엇이 다른가요?"),
    keys: ["대행사", "차이", "다른점", "약정"],
  },
  {
    id: "how-order",
    cat: "order",
    q: "주문은 어떻게 해요?",
    a: from(ORDER_FAQS, "주문은 어떻게 하나요?"),
    keys: ["주문", "주문방법", "어떻게주문", "구매", "신청"],
    link: { href: "/pricing/", label: "상품 주문하러 가기" },
  },
  {
    id: "min-order",
    cat: "order",
    q: "최소 주문 수량이 있어요?",
    a: from(ORDER_FAQS, "최소 주문 수량이 있나요?"),
    keys: ["최소", "최소주문", "최소수량", "몇건부터", "소량"],
  },
  {
    id: "charge",
    cat: "order",
    q: "캐시 충전은 어떻게 해요?",
    a: "상품은 캐시로 주문해요. 1캐시 = 1원(부가세 별도)이고, 충전할 때 부가세 10%를 더해 결제해요(예: 100,000캐시 → 110,000원). 마이페이지나 주문창에서 [충전]을 눌러, 충전 창에 표시된 결제 수단(무통장입금 등)으로 충전할 수 있어요.",
    keys: ["충전", "캐시", "결제", "포인트", "카드결제"],
    link: { href: "/mypage/", label: "캐시 충전하러 가기" },
  },
  {
    id: "bank",
    cat: "order",
    q: "무통장입금 계좌가 어디예요?",
    a: `${from(ORDER_FAQS, "무통장입금으로 충전할 수 있나요?")}\n입금 계좌: ${COMPANY.bankAccount.bank} ${COMPANY.bankAccount.number} (예금주 ${COMPANY.bankAccount.holder})`,
    keys: ["무통장", "계좌", "입금", "계좌번호", "송금", "이체"],
  },
  {
    id: "deposit-time",
    cat: "order",
    q: "입금하면 캐시는 언제 들어와요?",
    a: "무통장입금은 입금을 확인한 뒤 보통 10분 내외로 캐시가 적립돼요. 충전 신청 때 적은 입금자명과 실제 입금자명이 같아야 빨리 확인돼요. 적립 상태는 마이페이지 '내 캐시'에서 볼 수 있어요.",
    keys: ["입금확인", "언제적립", "적립", "캐시안들어", "충전안됨", "입금했", "반영"],
    link: { href: "/mypage/", label: "내 캐시 보기" },
  },
  {
    id: "vat",
    cat: "order",
    q: "부가세는 어떻게 계산돼요?",
    a: from(ORDER_FAQS, "부가세는 어떻게 계산되나요?"),
    keys: ["부가세", "vat", "세금", "부가가치세"],
  },
  {
    id: "invoice",
    cat: "order",
    q: "세금계산서·현금영수증 발행돼요?",
    a: "네. 캐시를 충전할 때 충전 창에서 현금영수증(소득공제·지출증빙) 또는 세금계산서를 신청할 수 있어요. 발행 전이라면 카카오톡 채널로 알려 주시면 바꿔 드려요.",
    keys: ["세금계산서", "현금영수증", "계산서", "증빙", "영수증"],
  },
  {
    id: "quote",
    cat: "order",
    q: "견적형(~ 표시) 상품은 어떻게 진행돼요?",
    a: from(ORDER_FAQS, "견적형(가격 '~' 표시) 상품은 어떻게 진행되나요?"),
    keys: ["견적", "물결", "시작가", "추가금"],
  },
  {
    id: "cash-refund",
    cat: "refund",
    q: "충전한 캐시 환불돼요?",
    a: from(ORDER_FAQS, "충전한 캐시를 환불받을 수 있나요?"),
    keys: ["환불", "캐시환불", "돌려", "반환", "충전취소"],
  },
  {
    id: "order-cancel",
    cat: "refund",
    q: "주문을 취소하면 어떻게 돼요?",
    a: from(ORDER_FAQS, "주문을 취소하면 어떻게 되나요?"),
    keys: ["취소", "주문취소", "캔슬", "철회"],
  },
  {
    id: "cash-expiry",
    cat: "refund",
    q: "캐시 유효기간이 있어요?",
    a: "유상으로 충전한 캐시는 마지막 충전일 또는 사용일로부터 5년 동안 쓸 수 있어요. 이벤트 등으로 무상 지급한 캐시는 지급할 때 안내한 기간 동안만 쓸 수 있어요.",
    keys: ["유효기간", "소멸", "만료", "기한", "사라"],
  },
  {
    id: "progress-check",
    cat: "progress",
    q: "주문 진행 상황은 어디서 봐요?",
    a: "마이페이지 맨 위 '진행 중인 프로그램'과 '내 주문'에서 주문별 진행 단계를 볼 수 있어요. 결과물이 올라오면 '컨펌 요청'에서 승인하거나 수정 요청을 남길 수 있어요.",
    keys: ["진행", "진행상황", "언제", "확인", "주문내역", "상태"],
    link: { href: "/mypage/#orders", label: "내 주문 보기" },
  },
  {
    id: "start-time",
    cat: "progress",
    q: "주문하면 언제 작업이 시작돼요?",
    a: "주문을 확인한 뒤 영업일 기준 1일 이내에 작업을 시작해요. 주문창에 넣어 주신 정보(플레이스 URL, 키워드, 원고 등)가 부족하면 확인 연락을 드린 뒤 시작해요.",
    keys: ["언제시작", "시작", "작업시작"],
  },
  {
    id: "duration",
    cat: "progress",
    q: "작업은 얼마나 걸려요?",
    a: "대부분의 상품은 작업을 시작하고 3영업일 이내에 끝나요. 리워드·관리 프로젝트처럼 기간을 정해 진행하는 상품은 주문한 기간 동안 진행돼요. 진행 단계는 마이페이지 '내 주문'에서 볼 수 있어요.",
    keys: ["며칠", "얼마나걸", "기간", "소요", "완료언제", "언제끝", "작업기간"],
  },
  {
    id: "post-removed",
    cat: "progress",
    q: "발행된 글이 삭제되거나 검색에서 사라지면요?",
    a: "'보장' 상품은 글이 삭제되거나 노출이 빠지면 그 기간은 보장 일수에서 카운트를 멈추고, 재발행·재노출된 뒤 다시 이어서 셉니다. 일반 배포형 블로그·카페 글은 발행 후 30일 안에 삭제되면 1회 재발행해 드려요. 발견하시면 글 링크와 함께 상담원에게 알려 주세요.",
    keys: ["삭제", "삭제됐", "글이삭제", "글삭제", "사라", "안보여", "내려갔", "재발행", "재노출", "as기준", "에이에스"],
  },
  {
    id: "shortfall",
    cat: "progress",
    q: "작업이 누락되거나 덜 진행되면 어떻게 돼요?",
    a: "약속한 수량보다 덜 진행되거나 누락된 부분이 확인되면, 부족한 만큼 추가로 진행해 보충해 드려요. 결과물을 보고 이상한 점이 있으면 마이페이지 '컨펌 요청'에서 [수정 요청]을 남기거나 상담원에게 알려 주세요.",
    keys: ["누락", "덜", "부족", "적게", "수량", "안됐", "안되", "수량부족", "빠졌", "보충", "as"],
  },
  {
    id: "deliverable",
    cat: "progress",
    q: "결과물은 어떻게 받아요?",
    a: "작업이 끝나면 결과(발행 링크, 세팅 전후 화면 등)를 마이페이지 '컨펌 요청'에 올려 드려요. 확인 후 [승인]하거나, 고칠 내용을 적어 [수정 요청]을 보내면 돼요.",
    keys: ["결과물", "결과", "보고서", "리포트", "컨펌", "수정요청", "링크"],
    link: { href: "/mypage/#confirm", label: "컨펌 요청 보기" },
  },
  {
    id: "guarantee",
    cat: "progress",
    q: "순위나 효과를 보장해 주나요?",
    a: "검색 순위와 효과는 각 플랫폼이 정하는 것이라 일반 상품은 보장하지 않아요. '보장'이 붙은 상품만 상품 상세에 적힌 조건(기간·미달 시 처리)대로 진행해요. 가짜 리뷰·가구매처럼 플랫폼 정책을 어기는 방식은 권하지 않아요.",
    keys: ["보장", "효과", "순위", "상위노출", "성과", "1위"],
  },
  {
    id: "password",
    cat: "account",
    q: "계정 아이디·비밀번호를 넘겨야 하나요?",
    a: from(SITE_FAQS, "계정 아이디나 비밀번호를 넘겨야 하나요?"),
    keys: ["비밀번호", "아이디", "계정", "로그인정보", "비번"],
  },
  {
    id: "signup",
    cat: "account",
    q: "회원가입은 어떻게 해요?",
    a: "카카오·네이버 간편가입이나 이메일로 가입할 수 있어요. 가입비는 없고, 가입하면 공개 단가 그대로 바로 주문할 수 있어요.",
    keys: ["회원가입", "가입", "가입방법", "카카오로그인", "네이버로그인", "로그인"],
    link: { href: "/start/", label: "무료 회원가입" },
  },
  {
    id: "contact",
    cat: "etc",
    q: "상담원과 직접 이야기하고 싶어요",
    a: `카카오톡 채널 1:1 상담이 가장 빨라요. 상담원은 평일 10시~18시에 답해 드리고, 주말·공휴일에 남긴 문의는 다음 영업일에 답해요. 전화 ${COMPANY.phone}, 이메일 ${COMPANY.email}로도 문의할 수 있어요.`,
    keys: ["상담원", "사람", "직원", "전화", "연락처", "이메일", "카톡", "카카오톡", "문의"],
  },
  {
    id: "hours",
    cat: "etc",
    q: "상담 운영 시간이 어떻게 돼요?",
    a: "상담원은 평일 10시~18시에 답해 드려요. 주말·공휴일에 남긴 문의는 다음 영업일에 순서대로 답해요. 자주 묻는 질문은 이 상담 창에서 언제든 바로 확인할 수 있어요.",
    keys: ["운영시간", "상담시간", "영업시간", "몇시", "주말", "공휴일", "언제답"],
  },
  {
    id: "consult-free",
    cat: "etc",
    q: "가입 전에 상담받을 수 있어요?",
    a: "네. 상품 구경하기 화면의 '회원가입 전 마케팅 상담하기!'에 업종과 목표를 남기면 담당자가 맞는 상품과 예산을 안내해요. 무료이고 가입하지 않아도 돼요.",
    keys: ["무료상담", "가입전", "가입안하고", "상담받"],
    link: { href: "/pricing/", label: "상담 신청하러 가기" },
  },
  {
    id: "recommend",
    cat: "price",
    q: "어떤 상품부터 하면 좋을까요?",
    a: "업종과 목표에 따라 맞는 상품이 달라요. 상품 구경하기의 '🎯 내게 맞는 상품 찾기'에서 업종·목표를 고르면 추천 조합을 볼 수 있고, 무료 상담을 남기면 담당자가 업종에 맞는 상품과 예산을 직접 안내해 드려요.",
    keys: ["뭐부터", "무엇부터", "어떤상품", "추천", "처음", "시작하려", "뭘해야", "맞는상품"],
    link: { href: "/pricing/", label: "내게 맞는 상품 찾기" },
  },
  {
    id: "industry",
    cat: "etc",
    q: "진행이 안 되는 업종도 있나요?",
    a: "업종 제한은 따로 없어요. 다만 법령이나 각 플랫폼 정책상 광고가 제한되는 표현(예: 의료광고 심의 대상 표현, 근거 없는 효능·보장 문구)은 그 기준에 맞춰 다듬어 진행해요.",
    keys: ["업종", "업종제한", "병원", "의료", "가능한업종", "안되는업종", "제한", "진행가능", "받아주"],
  },
  {
    id: "bulk",
    cat: "price",
    q: "대량 주문하면 할인되나요?",
    a: "기본은 누구에게나 같은 공개 단가예요. 대량 주문은 상담 후 수량과 기간을 보고 따로 협의해 드려요. 카카오톡 상담으로 원하는 상품과 수량을 알려 주세요.",
    keys: ["할인", "대량", "많이", "단골할인", "협의", "싸게", "에누리"],
  },
  {
    id: "change-order",
    cat: "order",
    q: "주문한 뒤 키워드·원고를 바꿀 수 있나요?",
    a: "주문 상태가 '제작중'으로 바뀌기 전(접수 단계)에는 변경을 요청할 수 있어요. 원고는 컨펌 단계에서 [승인]하기 전까지 수정 요청을 남길 수 있고, 승인한 뒤에는 바꿀 수 없어요. 주문 상태는 마이페이지 '내 주문'에서 볼 수 있어요.",
    keys: ["변경", "수정", "바꾸", "키워드변경", "원고수정", "주문변경", "내용변경"],
    link: { href: "/mypage/#orders", label: "내 주문 상태 보기" },
  },
  {
    id: "guarantee-diff",
    cat: "price",
    q: "블로그 24시간 보장과 25일 보장은 뭐가 달라요?",
    a: `둘 다 통합검색 1페이지 노출을 보장하는 상품이에요. 24시간 보장(${priceOf("블로그 상위노출 24시간 보장")}부터)은 1페이지 노출을 확인하는 형태로 이벤트·오픈 소식에 맞고, 25일 보장(${priceOf("블로그 상위노출 25일 보장")}부터)은 한 달 중 25일 동안 1페이지 유지를 보장해 꾸준한 문의가 필요한 업종에 맞아요. 키워드 난이도에 따라 추가 금액이 생길 수 있고, 작업 전에 안내해요(부가세 별도).`,
    keys: ["24시간", "25일", "보장차이", "보장상품", "1페이지보장", "상위노출보장"],
    link: { href: "/services/blog/", label: "블로그 상품 보기" },
  },
  {
    id: "keyword-difficulty",
    cat: "price",
    q: "키워드에 따라 가격이 달라져요?",
    a: "일반 배포·리워드처럼 단가가 공개된 상품은 키워드와 상관없이 같은 단가예요. 상위노출 보장형과 가격 앞에 '~'가 붙은 견적형 상품은 키워드 난이도(검색량·경쟁)에 따라 추가 금액이 생길 수 있고, 작업을 시작하기 전에 먼저 안내해요.",
    keys: ["키워드난이도", "난이도", "키워드마다", "키워드따라", "경쟁", "검색량"],
  },
  {
    id: "optimal-blog",
    cat: "price",
    q: "최적 블로그·준최적 블로그가 뭐예요?",
    a: `네이버 공식 등급이 아니라, 블로그의 검색 노출력을 나누는 업계 용어예요. 노출력이 높을수록 단가가 높아요. 마케팅방주 기준 블로그 실명 배포 ${priceOf("블로그 실명 배포")}, 플레이스용 준최적 ${priceOf("플레이스용 준최적 블로그 배포")}부터, 고품질 준최적 ${priceOf("고품질 준최적 블로그 배포")}, 최적 배포 ${priceOf("블로그 최적 배포")}예요(1건, 부가세 별도).`,
    keys: ["최적", "준최적", "최적블로그", "준최적블로그", "블로그지수", "지수", "등급"],
    link: { href: "/column/optimal-vs-semi-optimal-blog/", label: "자세히 읽기" },
  },
  {
    id: "manuscript",
    cat: "order",
    q: "원고나 사진은 제가 준비해야 하나요?",
    a: `주문창에서 업체명, 대표 상품·서비스, 강점처럼 글에 들어갈 가이드 항목을 받고 사진도 올릴 수 있어요. 원고를 직접 주셔도 되고, 원고가 필요하면 블로그용 원고 작성(${priceOf("블로그용 원고 작성")}/1건)이나 AI 원고 도구를 쓸 수 있어요. 사진은 직접 찍은 실제 사진이 가장 좋아요.`,
    keys: ["원고", "사진", "이미지", "자료", "가이드", "준비해", "직접써"],
  },
  {
    id: "regulated-blog",
    cat: "price",
    q: "병원·법률·금융 업종도 블로그 배포 되나요?",
    a: `네. 병원·법률·금융 카테고리는 전용 상품인 블로그 최적 배포 (병원·법률·금융) ${priceOf("블로그 최적 배포 (병원·법률·금융)")}/1건(부가세 별도)으로 주문해 주세요. 의료광고처럼 심의·표현 기준이 있는 업종은 그 기준에 맞춰 문구를 다듬어 진행해요.`,
    keys: ["병원", "법률", "금융", "의원", "한의원", "변호사", "보험", "대출"],
  },
  {
    id: "approve",
    cat: "progress",
    q: "작업이 끝나면 꼭 승인(구매확정)해야 하나요?",
    a: "결과물이 올라오면 마이페이지 '컨펌 요청'에서 확인해 [승인]하거나 [수정 요청]을 남겨 주세요. 원고는 승인하기 전까지 수정 요청을 할 수 있고, 승인한 뒤에는 바꿀 수 없어요.",
    keys: ["승인", "구매확정", "확정", "검수", "컨펌해야"],
    link: { href: "/mypage/#confirm", label: "컨펌 요청 보기" },
  },
  {
    id: "reporter",
    cat: "product",
    q: "체험단·기자단도 모집해 주나요?",
    a: "네. 업종·지역에 맞는 체험단·기자단을 모집해 블로그·인스타·플레이스에 실제 후기를 쌓는 상품이 있어요. 모집 채널·인원·후기 형태에 따라 건별 견적이고, 체험 상품(또는 서비스) 제공이 필요해요. 대가를 받은 후기에는 광고(협찬) 표시가 들어가요.",
    keys: ["체험단", "기자단", "체험단모집", "리뷰어"],
    link: { href: "/services/experience/", label: "체험단 상품 보기" },
  },
  {
    id: "daangn-ads",
    cat: "product",
    q: "당근 광고 세팅도 해 주나요?",
    a: "네. 당근 비즈프로필 개설·정보 세팅과 당근 광고계정 생성·연결(비즈프로필·광고계정 세팅), 전문가모드 광고 세팅을 해 드려요. 두 상품 모두 범위에 따라 별도 문의로 안내해요.",
    keys: ["당근광고", "광고세팅", "광고계정", "전문가모드", "비즈프로필세팅"],
    link: { href: "/pricing/?cat=daangn", label: "당근 상품 보기" },
  },
  {
    id: "quote-how",
    cat: "order",
    q: "견적은 어떻게 받아요?",
    a: "견적형 상품은 카카오톡 상담이나 상품 페이지의 [견적 문의]로 업종, 키워드, 원하는 기간·수량을 알려 주시면 확인 후 금액을 안내해요. 안내받은 금액은 캐시를 충전해 결제해요.",
    keys: ["견적받", "견적은", "어떻게받", "견적문의", "결제요청", "견적서", "얼마나나와"],
  },
  {
    id: "homepage",
    cat: "product",
    q: "홈페이지 제작도 해 주나요?",
    a: `네. 반응형 홈페이지 제작(퀄리티형)이 ${priceOf("반응형 홈페이지 제작 (퀄리티형)")}(1건, 부가세 별도)이에요. 모바일 반응형, 기본 SEO, 1년 호스팅, 1년 텍스트 수정 무제한이 포함되고 약 7일 뒤 오픈돼요. 팝업배너나 대규모 수정은 별도이고, 로고가 없으면 로고 제작(심플) ${priceOf("로고 제작 (심플)")}을 함께 주문할 수 있어요.`,
    keys: ["홈페이지", "홈페이지제작", "웹사이트", "사이트제작", "사이트만들", "랜딩페이지", "로고제작"],
    link: { href: "/store/homepage/", label: "홈페이지 제작 보기" },
  },
  {
    id: "seo-backlink",
    cat: "product",
    q: "SEO 작업이나 백링크 작업만 따로 해 주나요?",
    a: "SEO 작업이나 백링크 작업만 따로 진행하지는 않아요. 홈페이지 제작에는 기본 SEO가 포함돼 있고, 네이버 플레이스는 '플레이스 메타데이터 기반 SEO 전문 세팅', AI 검색은 'AI 검색 최적화(AEO) 기본 세팅' 상품으로 진행할 수 있어요.",
    keys: ["seo", "백링크", "검색엔진최적화", "구글seo", "링크작업", "상위노출작업"],
  },
  {
    id: "individual",
    cat: "order",
    q: "사업자가 아니어도 주문할 수 있어요?",
    a: "네, 개인도 주문할 수 있어요. 증빙은 사업자라면 세금계산서, 개인이라면 현금영수증을 발행할 수 있고, 발행하지 않아도 돼요. 캐시를 충전할 때 충전 창에서 고르면 돼요.",
    keys: ["개인", "사업자아니", "사업자없", "프리랜서", "개인도", "비사업자", "미발행"],
  },
  {
    id: "charge-limit",
    cat: "order",
    q: "최소·최대 충전 금액이 있어요?",
    a: `한 번에 ${MIN_CHARGE_CASH.toLocaleString("ko-KR")}캐시부터 ${MAX_CHARGE_CASH.toLocaleString("ko-KR")}캐시까지 10캐시 단위로 충전할 수 있어요. 결제 금액은 충전 캐시에 부가세 10%를 더한 금액이에요. 주문할 때 캐시가 모자라면 부족한 만큼 바로 충전하도록 안내해요.`,
    keys: ["최소충전", "최대충전", "충전금액", "얼마부터충전", "충전한도", "충전단위"],
  },
  {
    id: "guest-order",
    cat: "account",
    q: "회원가입 없이 주문할 수 있어요?",
    a: "상품과 단가는 가입 없이 모두 볼 수 있지만, 주문은 회원가입 후에 할 수 있어요. 카카오·네이버로 1분이면 가입되고, 가입하면 보던 상품 주문창으로 바로 돌아와요. 가입 전에 궁금한 점은 무료 상담으로 물어보세요.",
    keys: ["비회원", "가입없이", "가입안하고", "로그인없이", "비회원주문"],
    link: { href: "/start/", label: "무료 회원가입" },
  },
  {
    id: "multi-order",
    cat: "order",
    q: "여러 상품을 한 번에 주문할 수 있어요?",
    a: "상품마다 필요한 정보(키워드, URL, 원고 등)가 달라서 주문은 상품별로 따로 해요. 캐시를 한 번 충전해 두면 여러 상품을 이어서 바로 주문할 수 있어요. 추천 조합도 상품을 하나씩 주문하는 방식이에요.",
    keys: ["여러개", "한번에", "같이주문", "묶음", "장바구니", "패키지"],
  },
  {
    id: "reward-qty",
    cat: "product",
    q: "플레이스 리워드는 몇 타나 해야 해요?",
    a: from(SITE_FAQS, "네이버 플레이스 상위노출 비용은 얼마인가요?"),
    keys: ["몇타", "리워드수량", "타수", "몇개해야", "얼마나해야", "검색량3배"],
    link: { href: "/pricing/?cat=place", label: "플레이스 상품 보기" },
  },
  {
    id: "reward-no-rank",
    cat: "product",
    q: "리워드를 했는데 순위가 안 올라요",
    a: "리워드는 순위를 보장하는 상품이 아니에요. 순위는 키워드 경쟁 정도와 검색량, 리뷰·저장 같은 다른 신호도 함께 반영돼요. 1페이지를 목표로 한다면 키워드 검색량의 3배 정도 수량을 권장해요. 진행 중인 키워드와 수량을 상담으로 알려 주시면 조정 방법을 안내해 드릴게요.",
    keys: ["순위안올라", "안올라", "순위가안", "효과없", "리워드효과", "순위그대로", "안움직", "변화없"],
  },
  {
    id: "kakaomap-guarantee",
    cat: "product",
    q: "카카오맵 트렌드랭킹 보장은 어떻게 돼요?",
    a: from(SITE_FAQS, "카카오맵 트렌드 랭킹 1~6위 보장 상품이 있나요?"),
    keys: ["카카오맵보장", "트렌드랭킹", "트렌드랭킹보장", "랭킹보장", "카카오맵순위", "1~6위", "맛집탭"],
    link: { href: "/pricing/?cat=kakaomap", label: "카카오맵 상품 보기" },
  },
  {
    id: "ad-refund",
    cat: "product",
    q: "광고비 환급은 어떻게 받아요?",
    a: from(SITE_FAQS, "광고비 환급은 어떻게 받나요?"),
    keys: ["광고비환급", "환급", "광고비돌려", "페이백"],
    link: { href: "/services/refund/", label: "광고비 환급 보기" },
  },
  {
    id: "aeo",
    cat: "product",
    q: "챗GPT 같은 AI 답변에 우리 가게가 나오게 할 수 있어요?",
    a: from(SITE_FAQS, "ChatGPT 같은 AI 답변에 우리 가게가 나오게 할 수 있나요?"),
    keys: ["챗gpt", "ai답변", "ai검색", "aeo", "제미나이", "퍼플렉시티", "ai노출"],
    link: { href: "/services/ai-influencer/", label: "AI 검색 최적화 보기" },
  },
  {
    id: "ai-writer",
    cat: "product",
    q: "AI 원고 도구는 얼마예요?",
    a: from(SITE_FAQS, "블로그 원고를 대신 써주기도 하나요?"),
    keys: ["ai원고", "원고도구", "글써주", "원고대필", "대필"],
    link: { href: "/tools/blog-writer/", label: "AI 원고 쓰러 가기" },
  },
  {
    id: "ad-label",
    cat: "progress",
    q: "배포 글에 광고·협찬 표시가 들어가나요?",
    a: "네. 대가를 주고 쓴 글에는 공정거래위원회 추천·보증 심사지침에 따라 '광고', '협찬' 같은 경제적 이해관계 표시가 들어가요. 표시를 숨긴 글은 기만 광고가 될 수 있어서 빼지 않아요.",
    keys: ["광고표시", "협찬표시", "광고문구", "협찬", "표시빼", "광고티"],
    link: { href: "/column/sponsored-post-disclosure/", label: "광고 표시 안내 읽기" },
  },
  {
    id: "free-tools",
    cat: "etc",
    q: "무료 계산기는 뭐예요?",
    a: "사장님이 자주 계산하는 최저임금·주휴수당·4대보험·부가세·배달 수수료·마진 같은 계산기를 무료로 쓸 수 있어요. 입력한 값은 서버로 보내지 않고 브라우저에서만 계산해요.",
    keys: ["계산기", "무료계산기", "주휴수당계산", "마진계산", "급여계산", "부가세계산"],
    link: { href: "/tools/", label: "무료 계산기 보기" },
  },
  {
    id: "password-reset",
    cat: "account",
    q: "비밀번호를 잊어버렸어요",
    a: "로그인 화면의 '비밀번호를 잊으셨나요?'를 누르고 가입한 이메일을 입력하면 재설정 메일을 보내 드려요. 카카오·네이버로 가입했다면 해당 간편 로그인 버튼으로 로그인하세요.",
    keys: ["비밀번호찾기", "비번찾기", "비밀번호잊", "로그인안돼", "로그인이안", "재설정"],
    link: { href: "/start/", label: "로그인하러 가기" },
  },
  {
    id: "profile-edit",
    cat: "account",
    q: "내 정보(이름·연락처)는 어디서 바꿔요?",
    a: "마이페이지의 '내 정보'에서 이름·휴대폰 번호 등을 확인하고 수정할 수 있어요.",
    keys: ["내정보", "정보수정", "연락처변경", "이름변경", "회원정보"],
    link: { href: "/mypage/", label: "마이페이지로 가기" },
  },
  {
    id: "withdraw",
    cat: "account",
    q: "회원 탈퇴는 어떻게 해요?",
    a: "카카오톡 채널·전화·이메일로 탈퇴를 요청하면 바로 처리해 드려요. 남은 유상 캐시는 이용약관의 환불 기준에 따라 돌려드려요.",
    keys: ["탈퇴", "회원탈퇴", "계정삭제", "해지"],
  },
  {
    id: "privacy",
    cat: "account",
    q: "제 개인정보는 어떻게 관리돼요?",
    a: "가입·주문에 필요한 정보만 받고, 개인정보처리방침에 적힌 목적과 기간 안에서만 써요. 계정 비밀번호가 필요한 일부 상품은 비밀번호를 주문 내용과 따로 보관하고 작업이 끝나면 바로 지워요.",
    keys: ["개인정보", "정보보호", "개인정보처리방침", "정보유출"],
    link: { href: "/privacy/", label: "개인정보처리방침 보기" },
  },
];

/** Words people use for each product (on top of its display name). */
const PRODUCT_KEYS: Record<string, string[]> = {
  place: ["플레이스", "네이버지도", "리워드", "플레이스상위"],
  shopping: ["쇼핑", "스마트스토어", "쿠팡", "커머스"],
  blog: ["블로그배포", "블로그상위", "블로그노출"],
  blogwrite: ["ai원고", "원고작성", "원고도구"],
  "blog-neighbor": ["서로이웃", "이웃추가", "이웃늘리"],
  press: ["보도자료", "언론", "기사", "뉴스"],
  experience: ["체험단", "기자단", "후기모집"],
  instagram: ["인스타", "인스타그램"],
  youtube: ["유튜브"],
  kakaomap: ["카카오맵"],
  cafe: ["카페", "맘카페"],
  daangn: ["당근", "비즈프로필"],
  "ai-influencer": ["aeo", "ai검색", "ai인용", "인플루언서"],
  refund: ["광고비환급", "환급"],
  consulting: ["컨설팅", "막막", "전체관리"],
};

const productAnswer = (p: Product) =>
  [
    p.summary.join(" "),
    "",
    "진행 순서",
    ...p.detail.steps.map((st) => `· ${st.title.replace(/^\d+\.\s*/, "")}: ${st.desc}`),
    "",
    `비용: ${p.detail.costRange}`,
    ...(p.detail.materials?.length ? ["", "준비할 것", ...p.detail.materials.map((m) => `· ${m}`)] : []),
    ...(p.detail.conditions.length ? ["", "확인할 점", ...p.detail.conditions.map((c) => `· ${c}`)] : []),
  ].join("\n");

/** One "how it runs" answer per product, from the same data as /services/<slug>/. */
export function productFaqs(products: Product[] = PRODUCT_LIST): ChatFaq[] {
  return products.map((p) => ({
    id: `product-${p.slug}`,
    cat: "product",
    q: `${p.name} — 어떻게 진행돼요?`,
    a: productAnswer(p),
    keys: [...(PRODUCT_KEYS[p.slug] ?? []), p.name, "진행방법", "어떻게진행", "절차", "순서", "준비물", "준비할"],
    link: { href: `/services/${p.slug}/`, label: `${p.name} 자세히 보기` },
  }));
}

export const CHAT_FAQS: ChatFaq[] = [...CURATED_FAQS, ...priceFaqs(), ...productFaqs()];

/** Lowercase, drop spaces/punctuation and common endings so "환불 되나요?" ≈ "환불". */
export function normalize(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^0-9a-z가-힣]/g, "")
    .replace(/(인가요|나요|예요|이에요|에요|해요|할까요|돼요|되나요|있어요|있나요|어요|요)$/u, "");
}

const bigrams = (s: string) => new Set(Array.from({ length: Math.max(0, s.length - 1) }, (_, i) => s.slice(i, i + 2)));

function score(faq: ChatFaq, nq: string): number {
  let s = 0;
  for (const k of faq.keys) {
    const nk = normalize(k);
    if (nk && nq.includes(nk)) s += 2 + nk.length;
  }
  const a = bigrams(nq);
  const b = bigrams(normalize(faq.q));
  let overlap = 0;
  for (const x of a) if (b.has(x)) overlap++;
  return s + overlap;
}

export interface ChatFaqMatch {
  /** Confident single answer, or null. */
  best: ChatFaq | null;
  /** Other close questions to offer as buttons. */
  related: ChatFaq[];
}

/** Find the FAQ a typed question means. Price questions naming a channel win over generic ones. */
export function matchChatFaq(question: string, faqs: ChatFaq[] = CHAT_FAQS): ChatFaqMatch {
  const nq = normalize(question);
  if (nq.length < 2) return { best: null, related: [] };
  const ranked = faqs
    .map((f) => ({ f, s: score(f, nq) }))
    .filter((x) => x.s > 0)
    .sort((x, y) => y.s - x.s);
  if (!ranked.length) return { best: null, related: [] };
  const [top, second] = ranked;
  const confident = top.s >= 5 && (!second || top.s - second.s >= 2 || top.s >= 10);
  return {
    best: confident ? top.f : null,
    related: ranked
      .slice(confident ? 1 : 0, confident ? 3 : 4)
      .filter((x) => x.s >= 3)
      .map((x) => x.f),
  };
}
