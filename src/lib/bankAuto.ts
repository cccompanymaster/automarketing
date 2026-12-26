// Admin side of 입금 자동 확인 (docs/BANK_AUTO_CONFIRM.md): settings, the phone's
// connection details and the latest deposit notifications. The matching itself
// runs in the database (ingest_bank_deposit).

import { formatKrw } from "@/lib/cash";
import { getSupabase } from "@/lib/supabase";

export type DepositStatus = "credited" | "would_match" | "unmatched" | "unclear";

export interface BankDeposit {
  id: string;
  receivedAt: string;
  amount: number | null;
  raw: string | null;
  status: DepositStatus;
  reason: string | null;
  depositor: string | null;
  requestStatus: string | null;
  requestAmount: number | null;
}

export interface BankAuto {
  autoConfirm: boolean;
  maxAmount: number;
  lastSeenAt: string | null;
  token: string;
  /** A real deposit matched a request at least once, so auto can be turned on. */
  tested: boolean;
  deposits: BankDeposit[];
}

const DEPOSIT_LABEL: Record<DepositStatus, string> = {
  credited: "자동 충전 완료",
  would_match: "신청과 일치 · 확인 필요",
  unmatched: "맞는 신청 없음",
  unclear: "알림을 읽지 못함",
};

const REASON: Record<string, string> = {
  auto_off: "시험 모드라 충전하지 않았어요",
  name_only: "이름 뒤 숫자가 빠졌어요",
  over_limit: "자동 충전 한도를 넘었어요",
  repeat: "같은 알림이 하루 안에 다시 왔어요",
  no_request: "이 금액의 대기 신청이 없어요",
  name_mismatch: "금액은 맞지만 입금자명이 달라요",
  ambiguous: "맞는 신청이 여러 건이에요",
  format: "내용을 직접 확인해 주세요",
};
export function depositReason(d: Pick<BankDeposit, "reason" | "amount" | "requestAmount">): string {
  if (d.reason === "amount_mismatch" && d.amount && d.requestAmount) {
    const diff = d.requestAmount - d.amount;
    return `이름은 맞는데 신청 ${formatKrw(d.requestAmount)}보다 ${formatKrw(Math.abs(diff))} ${diff > 0 ? "적게" : "많이"} 들어왔어요`;
  }
  return (d.reason && REASON[d.reason]) || "";
}
export const depositLabel = (d: Pick<BankDeposit, "status" | "reason">): string =>
  d.reason === "amount_mismatch" ? "금액이 달라요" : DEPOSIT_LABEL[d.status];

const ERRORS: Record<string, string> = {
  forbidden: "관리자만 바꿀 수 있어요.",
  test_first: "실제 입금 알림이 신청과 한 번 맞은 뒤에 켤 수 있어요.",
  invalid_max: "한도는 1,100원 ~ 11,000,000원 사이로 입력해 주세요.",
};
const friendly = (message: string) => ERRORS[Object.keys(ERRORS).find((k) => message.includes(k)) ?? ""] ?? "처리하지 못했어요. 잠시 후 다시 시도해 주세요.";

/** Address the phone sends notifications to. */
export const bankNotifyUrl = (): string => `${process.env.NEXT_PUBLIC_SUPABASE_URL ?? ""}/functions/v1/bank-deposit`;

/** null in demo mode (no Supabase). */
export async function adminBankAuto(): Promise<BankAuto | null> {
  const sb = getSupabase();
  if (!sb) return null;
  const { data, error } = await sb.rpc("admin_bank_auto");
  if (error) throw new Error(friendly(error.message));
  return data as BankAuto;
}

export async function adminSetBankAuto(auto: boolean, maxAmount: number): Promise<void> {
  const sb = getSupabase();
  if (!sb) return;
  const { error } = await sb.rpc("admin_set_bank_auto", { p_auto: auto, p_max: maxAmount });
  if (error) throw new Error(friendly(error.message));
}

export async function adminRotateBankToken(): Promise<void> {
  const sb = getSupabase();
  if (!sb) return;
  const { error } = await sb.rpc("admin_rotate_bank_token");
  if (error) throw new Error(friendly(error.message));
}
