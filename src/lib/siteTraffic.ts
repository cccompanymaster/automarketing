import { touchFromVisit } from "@/lib/attribution";
import { getSupabase } from "@/lib/supabase";

export const channels = { direct: "직접·출처 없음", organic: "검색", paid: "유료 유입", social: "소셜", ai: "AI 검색", referral: "외부 사이트", campaign: "기타 캠페인" } as const;
export const sections = { home: "홈", pricing: "요금표", store: "상품", services: "서비스 소개", tools: "계산기·도구", blog: "블로그", column: "칼럼", signup: "가입 시작", other: "기타 공개 페이지" } as const;
type Channel = keyof typeof channels;
type Section = keyof typeof sections;

export function publicSection(path: string): Section | null {
  const first = path.split("/").filter(Boolean)[0] ?? "";
  if (["admin", "auth", "mypage", "site-metrics"].includes(first)) return null;
  if (!first) return "home";
  if (first === "start") return "signup";
  if (first === "delivery") return "tools";
  if (["pricing", "store", "services", "tools", "blog", "column"].includes(first)) return first as Section;
  return "other";
}

export function entryChannel(href: string, referrer: string): Channel {
  const touch = touchFromVisit(href, referrer);
  if (!touch) return "direct";
  const medium = touch.m.toLowerCase();
  if (medium === "ai") return "ai";
  if (["cpc", "ppc", "paid", "paid_social", "display", "cpm"].includes(medium)) return "paid";
  if (["organic", "social", "referral"].includes(medium)) return medium as Channel;
  return "campaign";
}

export interface TrafficReport {
  start: string;
  end: string;
  firstDay: string | null;
  total: number;
  byDay: { day: string; n: number }[];
  bySection: { section: Section; n: number }[];
  byChannel: { channel: Channel; n: number }[];
}

export function getTrafficReport(days: number): Promise<TrafficReport> {
  return getReport("days=" + days);
}

export function getIndexReport() {
  return getReport("view=google");
}

async function getReport(query: string) {
  const sb = getSupabase();
  if (!sb) throw new Error("운영 데이터 연결이 필요합니다.");
  const { data } = await sb.auth.getSession();
  if (!data.session) throw new Error("관리자 계정으로 다시 로그인해 주세요.");
  const response = await fetch("/site-metrics/report?" + query, {
    headers: { Authorization: "Bearer " + data.session.access_token, apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "" },
    cache: "no-store", credentials: "omit", redirect: "error", referrerPolicy: "no-referrer",
  });
  if (!response.ok) throw new Error(response.status === 403 || response.status === 401 ? "관리자 권한을 확인해 주세요." : "방문 통계를 불러올 수 없습니다.");
  return response.json();
}
