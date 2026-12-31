import { BONUS_MAX } from "@/lib/chargeBonus";
import { getSupabase } from "@/lib/supabase";

export interface PointMember {
  id: string;
  email: string;
  name: string | null;
  phone: string | null;
}

export interface PointWallet {
  email: string;
  balance: number;
  latest: string | null;
  history: { id: string; amount: number; memo: string; at: string; mine: boolean }[];
}

export interface PointRequest {
  user: string;
  email: string;
  amount: number;
  reason: string;
  latest: string | null;
  request: string;
}

export interface PointReceipt {
  id: string;
  amount: number;
  balance: number;
  memo: string;
}

export function pointProblem(raw: string, reason: string) {
  if (!/^[1-9]\d{0,6}$/.test(raw) || Number(raw) > BONUS_MAX)
    return "1~1,000,000 사이의 정수로 입력해 주세요.";
  if (!reason.trim() || reason.trim().length > 80 || /[\r\n\t]/.test(reason))
    return "회원에게 표시할 지급 사유를 1~80자로 입력해 주세요.";
  return null;
}

const problems: Record<string, string> = {
  forbidden: "관리자 권한을 확인해 주세요.",
  self_grant: "본인 계정에는 직접 지급할 수 없어요.",
  member_unavailable: "지급할 수 없는 회원입니다. 회원 정보를 다시 확인해 주세요.",
  invalid_grant: "지급 금액과 사유를 확인해 주세요.",
  request_conflict: "이미 처리된 요청입니다. 지급 내역을 확인해 주세요.",
  wallet_changed: "확인하는 동안 캐시 내역이 바뀌었어요. 창을 닫고 잔액을 다시 확인해 주세요.",
  bonus_unavailable: "포인트 기한을 설정하지 못해 지급을 취소했어요.",
  "Wallet requires reconciliation": "기존 잔액 확인이 필요해 지급을 중단했어요.",
};

async function call<T>(name: string, params: Record<string, unknown>): Promise<T> {
  const client = getSupabase();
  if (!client) throw new Error("실제 포인트 지급은 운영 관리자 화면에서만 가능해요.");
  const { data, error } = await client.rpc(name, params);
  if (error || data == null) {
    throw new Error(problems[error?.message ?? ""] ?? (name === "admin_grant_member_points"
      ? "지급 결과를 확인하지 못했어요. 같은 요청을 다시 확인하거나 최근 지급 내역을 확인해 주세요."
      : "회원 정보를 불러오지 못했어요. 잠시 후 다시 시도해 주세요."));
  }
  return data as T;
}

export const findPointMembers = (query: string) =>
  call<PointMember[]>("admin_point_members", { p_query: query.trim() });

export async function pointPreview(member: PointMember) {
  const result = await call<PointWallet>("admin_point_preview", { p_user: member.id });
  if (result.email !== member.email) throw new Error("회원 정보가 바뀌었어요. 다시 검색해 주세요.");
  return result;
}

export async function grantPoints(r: PointRequest) {
  const problem = pointProblem(String(r.amount), r.reason);
  if (problem) throw new Error(problem);
  return call<PointReceipt>("admin_grant_member_points", {
    p_user: r.user, p_email: r.email, p_amount: r.amount,
    p_reason: r.reason.trim(), p_latest: r.latest, p_request: r.request,
  });
}
