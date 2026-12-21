"use client";

import Image from "next/image";
import { useRef, useState, type TouchEvent } from "react";
import { track } from "@/lib/analytics";

const base = (process.env.NEXT_PUBLIC_BASE_PATH ?? "") + "/store/noah/";
const designs = [
  { slug: "cafe", name: "오월의 다정", industry: "카페·베이커리" },
  { slug: "studio", name: "무드그래프 스튜디오", industry: "사진·영상 스튜디오" },
  { slug: "interior", name: "여백 스튜디오", industry: "인테리어" },
  { slug: "saas", name: "Stackline", industry: "협업 SaaS" },
  { slug: "clinic", name: "본연 클리닉", industry: "성형외과·피부과" },
  { slug: "manufacture", name: "한울정밀", industry: "정밀 부품 제조" },
  { slug: "pilates", name: "루티드 필라테스", industry: "필라테스" },
  { slug: "pension", name: "산일호 풀빌라", industry: "펜션·풀빌라" },
  { slug: "accounting", name: "Sumday", industry: "세무·회계 SaaS" },
  { slug: "law", name: "정평 법무법인", industry: "법무법인" },
  { slug: "beauty", name: "단정 에스테틱", industry: "피부관리" },
  { slug: "academy", name: "메리트 입시컨설팅", industry: "학원·교육" },
  { slug: "restaurant", name: "화월", industry: "한식 다이닝" },
  { slug: "dental", name: "라온치과의원", industry: "치과" },
  { slug: "insurance", name: "온재무설계", industry: "보험·재무설계" },
  { slug: "ai-agent", name: "Kairos", industry: "AI 에이전트 SaaS" },
  { slug: "fintech", name: "온플로우", industry: "핀테크" },
  { slug: "keyboard", name: "hollow", industry: "키보드 쇼핑몰" },
  { slug: "agency-quote", name: "위즈웍스", industry: "에이전시" },
  { slug: "agency-dark", name: "논픽셀", industry: "디자인 스튜디오" },
  { slug: "agency-interactive", name: "플럭스랩", industry: "인터랙티브 스튜디오" },
];

const control = "inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-slate-200 text-slate-800 transition-colors hover:border-emerald-500 hover:bg-emerald-50";
const number = (n: number) => String(n).padStart(2, "0");

function Chevron({ back = false }: { back?: boolean }) {
  return (
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d={back ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"} />
    </svg>
  );
}

export function HomepageMockups() {
  const [index, setIndex] = useState(0);
  const [zoom, setZoom] = useState(false);
  const current = designs[index];
  const strip = useRef<HTMLDivElement>(null);
  const viewer = useRef<HTMLDialogElement>(null);
  const finger = useRef<{ x: number; y: number } | null>(null);
  const src = base + current.slug + ".webp";
  const description = current.name + " " + current.industry + " 홈페이지의 PC와 모바일 디자인 시안";

  function select(value: number) {
    const next = (value + designs.length) % designs.length;
    if (next === index) return;
    setZoom(false);
    setIndex(next);
    const row = strip.current;
    const thumb = row?.children[next] as HTMLButtonElement | undefined;
    if (row && thumb) {
      row.scrollLeft = thumb.offsetLeft - (row.clientWidth - thumb.offsetWidth) / 2;
      if (row.contains(document.activeElement)) thumb.focus({ preventScroll: true });
    }
    track("reference_view", { design: designs[next].slug, product_slug: "homepage" });
  }

  const swipe = {
    onTouchStart(e: TouchEvent) {
      const t = e.touches[0];
      finger.current = e.touches.length === 1 ? { x: t.clientX, y: t.clientY } : null;
    },
    onTouchEnd(e: TouchEvent) {
      if (!finger.current) return;
      const dx = e.changedTouches[0].clientX - finger.current.x;
      const dy = e.changedTouches[0].clientY - finger.current.y;
      finger.current = null;
      if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy) * 1.5) select(index + (dx < 0 ? 1 : -1));
    },
  };

  const caption = (
    <div className="flex min-w-0 items-center justify-between gap-2" aria-live="polite" aria-atomic="true">
      <div className="min-w-0">
        <p className="text-xs font-bold text-emerald-700">{current.industry}</p>
        <p className="text-base font-extrabold tracking-tight text-slate-900 sm:text-lg">{current.name}</p>
      </div>
      <span className="ml-auto shrink-0 text-sm font-semibold tabular-nums text-slate-500">
        <b className="text-slate-900">{number(index + 1)}</b> / {designs.length}
      </span>
      <button type="button" aria-label="이전 시안" className={control} onClick={() => select(index - 1)}><Chevron back /></button>
      <button type="button" aria-label="다음 시안" className={control} onClick={() => select(index + 1)}><Chevron /></button>
    </div>
  );

  return (
    <section
      className="min-w-0 self-start"
      aria-label="노아홈페이지 반응형 디자인 시안"
      onKeyDown={(e) => {
        if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
        e.preventDefault();
        select(index + (e.key === "ArrowLeft" ? -1 : 1));
      }}
    >
      <button type="button" className="relative block w-full cursor-zoom-in overflow-hidden rounded-2xl bg-slate-100 sm:rounded-3xl"
        aria-label={current.name + " 시안 크게 보기"} aria-haspopup="dialog" onClick={() => viewer.current?.showModal()} {...swipe}>
        <Image key={current.slug} src={src} alt={description} width={1440} height={1008} loading="eager" className="aspect-10/7 w-full object-contain" />
        <span className="absolute top-3 right-3 flex size-10 items-center justify-center rounded-full bg-slate-950/75 text-white">
          <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" fill="none" strokeWidth="2" strokeLinecap="round">
            <circle cx="10" cy="10" r="7" /><path d="M15 15l6 6M7 10h6m-3-3v6" />
          </svg>
        </span>
      </button>
      <div className="my-3">{caption}</div>
      <div className="relative flex gap-2 overflow-x-auto p-1 pb-2 [scrollbar-width:thin]" ref={strip} role="group" aria-label="업종별 시안 선택">
        {designs.map((d, i) => (
          <button key={d.slug} type="button" aria-pressed={i === index} aria-label={d.industry + " " + d.name}
            onClick={() => select(i)} className="w-[21%] min-w-[70px] shrink-0 overflow-hidden rounded-lg bg-slate-100 aria-pressed:ring-2 aria-pressed:ring-emerald-600 aria-pressed:ring-offset-2">
            <Image src={base + d.slug + "-thumb.webp"} alt={`${d.industry} 홈페이지 시안 · ${d.name}`} width={200} height={140} className="w-full" />
          </button>
        ))}
      </div>
      <p className="mt-1 text-[13px] text-slate-500">노아홈페이지의 PC·모바일 디자인 예시입니다.</p>
      <dialog ref={viewer} onClose={() => setZoom(false)} aria-label="디자인 시안 확대" className="fixed inset-0 m-auto w-[min(96vw,1180px)] max-w-none rounded-2xl bg-white p-3 backdrop:bg-slate-950/85 sm:p-5">
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="font-bold text-slate-900">PC·모바일 시안</span>
          <button type="button" className="ml-auto min-h-11 px-2 text-sm font-bold text-emerald-700" onClick={() => setZoom(!zoom)}>{zoom ? "전체 보기" : "2배 확대"}</button>
          <button type="button" className={control} aria-label="확대 창 닫기" onClick={() => viewer.current?.close()}>
            <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="m5 5 14 14M5 19 19 5" /></svg>
          </button>
        </div>
        <div className="mb-3 max-h-[max(48dvh,calc(100dvh-200px))] overflow-auto overscroll-contain rounded-xl bg-slate-100" {...(zoom ? {} : swipe)}>
          <Image key={current.slug} src={src} alt={description} width={1440} height={1008} className={zoom ? "w-[200%] max-w-none" : "mx-auto max-h-[max(48dvh,calc(100dvh-200px))] w-full object-contain"} />
        </div>
        {caption}
      </dialog>
    </section>
  );
}
