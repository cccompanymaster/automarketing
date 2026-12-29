import Link from "next/link";
import { readingGuide } from "@/lib/storeAnswer";
import { PRICING } from "@/lib/pricing";
import { storeProducts } from "@/lib/store";
import { BLOG, COLUMN, getPublishedPosts } from "@/lib/blog";

type Guide = readonly [string, string, ...[string, string][]];

// Keep the publishing calendar authoritative even if an article is rescheduled.
const guides: Record<string, Guide> = {
  blog: [
    "매장 운영비, 무엇부터 계산할까요?",
    "매출 목표를 잡을 때는 월 고정비와 한 건당 남는 금액을 먼저 확인하세요. 직원을 채용할 때는 급여 명세와 지급 일정을 함께 챙기세요.",
    ["/blog/breakeven-point-calculation/", "손익분기점 계산 예시"],
    ["/tools/fixed-cost/", "월 고정비 계산"],
    ["/tools/breakeven/", "손익분기점 직접 계산"],
    ["/blog/wage-payment-rules/", "급여 지급 기준"],
    ["/column/marketing-budget-plan/", "첫 홍보 예산 세우기"],
  ],
  column: [
    "첫 홍보를 준비하는 순서",
    "검색으로 매장을 찾는 고객이 어떤 지역명과 업종을 쓰는지 적어 보세요. 대표 사진과 소개 글을 정리한 다음, 맡길 작업의 범위와 비용을 비교하세요.",
    ["/column/local-keyword-guide/", "지역 키워드 고르기"],
    ["/column/place-cover-photo-guide/", "매장 대표 사진 고르기"],
    ["/blog/marketing-agency-cost/", "대행 비용 비교"],
    ["/services/blog-pack/", "블로그 작업 범위 비교"],
    ["/pricing/", "상품별 요금 확인"],
  ],
  "place-map": [
    "방문 고객이 길을 찾기까지",
    "가게 이름을 모르는 손님이라면 지역명과 메뉴를 검색했을 때 어떤 사진을 보고 들어올까요? 매장 입구와 대표 메뉴가 잘 보이는지 먼저 확인하세요. 매장을 찾고도 전화로 길을 묻는 경우에는 지도 핀과 실제 출입구 위치, 주차장 안내를 대조해 보세요. 변경 전후에는 같은 요일의 길찾기와 전화 문의를 따로 비교하세요.",
    ["/column/smartplace-keyword-setup/", "플레이스 키워드 설정"],
    ["/column/kakaomap-store-registration/", "카카오맵 매장 등록"],
    ["/column/place-cover-photo-guide/", "목록용 사진 고르기"],
  ],
  consulting: [
    "상담 전에 어느 숫자를 준비할까요?",
    "지난 4주 동안 문의가 몇 건 왔고 그중 몇 건이 결제로 이어졌는지 적어 보세요. 문의 20건에 결제 5건이라면 전환율은 25%예요. 이 비율이 같다고 가정하면 결제 3건을 더 얻으려면 새 문의 12건이 필요해요. 한 건당 남는 금액을 함께 적어 두면 감당할 수 있는 홍보비를 정하기 쉬워요.",
    ["/tools/breakeven/", "비용을 회수할 매출 계산"],
    ["/tools/fixed-cost/", "매달 나가는 비용 점검"],
    ["/blog/marketing-agency-cost/", "대행 비용 비교"],
  ],
  place: [
    "검색한 손님이 방문까지 이어지나요?",
    "매장 이름으로 검색해 길찾기부터 해 보세요. 같은 건물에 출입구가 둘이라면 손님이 자주 헤매는 지점의 사진과 층수를 먼저 올리세요. 정보 수정 전후 2주씩 같은 요일의 길찾기와 예약 건수를 나란히 놓고, 휴무일이나 행사도 따로 표시해 두세요.",
    ["/column/place-cover-photo-guide/", "대표 사진 고르는 기준"],
    ["/blog/naver-place-ranking-tips/", "플레이스 운영 점검하기"],
    ["/services/consulting/", "상담에 필요한 수치 정리"],
  ],
  press: [
    "보도자료 한 건의 견적을 비교할 때",
    "예를 들어 한 곳은 원고 작성과 사진 정리까지 포함하고 다른 곳은 배포만 맡는다면, 같은 매체 수라도 총비용이 달라져요. 원고 수정 횟수, 배포 예정 매체, 게재가 어려울 때의 처리 방법을 견적서에서 각각 확인하세요.",
    ["/store/press/", "매체별 배포 상품 보기"],
    ["/column/content-writing-cost/", "별도 원고료 비교"],
  ],
  "blog-pack": [
    "기존 글을 손볼까요, 새로 쓸까요?",
    "이미 글이 있다면 제목으로 검색해 노출 여부를 확인하세요. 글을 읽어도 문의가 적다면 가격 예시와 실제 작업 과정, 신청 방법부터 보완해 보세요. 새 글이 필요하면 고객이 자주 묻는 질문 하나를 고르고 사진 제공, 원고 작성, 수정과 발행을 각각 누가 맡을지 정하세요.",
    ["/column/blog-exposure-check/", "발행한 글 확인하기"],
    ["/column/blog-keyword-guide/", "고객 질문을 주제로 바꾸기"],
    ["/column/content-writing-cost/", "원고 비용 비교"],
    ["/store/blog-write/", "원고만 맡길 때의 단가와 옵션"],
  ],
  payroll: [
    "급여 계산 후 챙길 일",
    "지급 대상에 맞는 계산 내역을 정리하고 명세서 교부와 신고 일정을 확인하세요.",
    ["/blog/payslip-issuance-obligation/", "급여명세서 항목"],
    ["/blog/daily-worker-withholding-tax/", "일용직 원천징수 예시"],
    ["/blog/withholding-tax-filing-schedule/", "원천세 신고 일정"],
  ],
  "startup-cost": [
    "오픈 전, 비용표에 빠진 항목이 있나요?",
    "매장 등록과 개점 홍보 일정을 잡고, 일회성 제작비와 매달 나갈 비용을 구분해 보세요.",
    ["/column/store-opening-marketing-checklist/", "개점 홍보 체크리스트"],
    ["/store/homepage/", "홈페이지 제작 범위와 비용"],
    ["/tools/startup-runway/", "운영자금으로 버틸 기간"],
    ["/tools/loan/", "대출 월 상환액 계산"],
  ],
  "startup-runway": [
    "운영 기간을 늘리려면",
    "비수기 매출로도 감당할 수 있는 고정비를 구한 뒤, 홍보에 쓸 수 있는 월 한도를 정하세요.",
    ["/blog/rent-to-sales-ratio/", "매출 대비 임대료"],
    ["/column/marketing-budget-plan/", "홍보 예산 계획"],
    ["/tools/breakeven/", "필요 매출 역산"],
    ["/services/consulting/", "매장 홍보 방향 상담"],
  ],
  "breakeven-point-calculation": [
    "우리 가게 숫자로 계산하기",
    "월세와 인건비를 정리한 뒤 손익분기 매출을 구해 보세요. 추가 홍보비를 넣으면 매출 목표가 얼마나 달라지는지도 비교할 수 있어요.",
    ["/tools/breakeven/", "손익분기점 계산기"],
    ["/column/marketing-budget-plan/", "마케팅 예산 짜기"],
    ["/column/off-peak-customers/", "한산한 시간대에 손님을 늘리는 방법"],
    ["/pricing/", "작업별 단가표"],
  ],
  "daily-worker-withholding-tax": [
    "지급일에 바로 확인할 자료",
    "같은 달에 근무한 날짜와 지급한 금액을 대조한 뒤 신고 일정까지 확인하세요.",
    ["/tools/withholding/", "원천징수 계산기"],
    ["/blog/withholding-tax-filing-schedule/", "신고 일정 확인"],
    ["/blog/", "사장님 실무 글 모음"],
  ],
};

// Reverse the editorial mapping, only for the exact column referenced by a live product.
export function RelatedStore({ slug }: { slug: string }) {
  const item = storeProducts(PRICING).find(p => readingGuide[p.id]?.[0] === slug);
  if (!item) return null;
  return (
    <aside className="mt-6 rounded-xl border border-emerald-100 bg-emerald-50 p-5 print:hidden">
      <h2 className="text-base font-bold text-slate-900">작업을 맡기기 전에</h2>
      <Link prefetch={false} href={`/store/${item.id}/`} className="mt-2 block break-keep py-2 text-sm font-semibold text-emerald-800 underline underline-offset-4">
        {item.title} 비용과 준비 자료 확인하기 →
      </Link>
    </aside>
  );
}

export function ReadingPath({ topic }: { topic: string }) {
  const guide = guides[topic];
  if (!guide) return null;
  const [heading, body, ...links] = guide;
  const visible = links.filter(([href]) => {
    const collection = [BLOG, COLUMN].find((c) => href.startsWith(c.path) && href !== c.path);
    return !collection || getPublishedPosts(collection).some((p) => href === collection.path + p.slug + "/");
  });
  if (!visible.length) return null;
  return (
    <section className="mt-6 rounded-2xl border border-emerald-100 bg-emerald-50/60 p-5 print:hidden">
      <h2 className="text-base font-bold text-slate-900">{heading}</h2>
      <p className="mt-2 break-keep text-sm leading-6 text-slate-700">{body}</p>
      <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1">
        {visible.map(([href, label]) => (
          <li key={href}><Link href={href} prefetch={false} className="inline-flex min-h-10 items-center text-sm font-semibold text-emerald-800 hover:underline">{label} →</Link></li>
        ))}
      </ul>
    </section>
  );
}
