// 회원 탈퇴 처리 (admin → 회원). The server does everything in one transaction
// (supabase/member_withdrawal.sql): personal data goes, records the law makes us
// keep move to separate storage. Uploaded files are deleted here afterwards,
// because only the Storage API may remove them.

import { getSupabase } from "@/lib/supabase";
import { ORDER_FILES_BUCKET } from "@/lib/orderFiles";

export interface WithdrawalPreview {
  email: string;
  paidCash: number;
  bonusCash: number;
  orders: number;
  charges: number;
  files: number;
  /** What must be settled first; the server refuses while any is left. */
  blockers: string[];
  /** The member's 탈퇴 신청 문의, newest first. */
  requests: { code: string; name: string; contact: string; createdAt: string }[];
}

export interface WithdrawalRecord {
  id: string;
  withdrawnAt: string;
  retainUntil: string;
  paidCash: number;
  bonusCash: number;
  refundKrw: number;
  waived: boolean;
  orders: number;
  charges: { createdAt: string; amount: number; depositor: string; receiptType: string; receiptInfo: Record<string, string>; memo: string | null }[];
  inquiries: { createdAt: string; code: string; topic: string; name: string; contact: string; message: string }[];
  /** Uploaded files still waiting to be deleted. */
  files: string[];
}

/** Paid cash with its VAT: what 약관 제8조 returns within 7 days of charging. */
export const fullRefund = (paidCash: number) => Math.ceil((paidCash * 11) / 10);
/** Lowest the server accepts (제8조 allows deducting up to 10% in costs). */
export const minRefund = (paidCash: number) => Math.floor((paidCash * 9) / 10);

/** Why this refund can't be recorded, or null when it's fine. */
export function refundProblem(paidCash: number, refundKrw: number, waived: boolean): string | null {
  if (paidCash === 0 || waived) return null;
  if (!Number.isInteger(refundKrw) || refundKrw <= 0) return "회원에게 보낸 환불 금액을 적어 주세요.";
  const [lo, hi] = [minRefund(paidCash), fullRefund(paidCash)];
  if (refundKrw < lo || refundKrw > hi)
    return `환불 금액은 ${lo.toLocaleString("ko-KR")}원에서 ${hi.toLocaleString("ko-KR")}원 사이여야 해요.`;
  return null;
}

function client() {
  const sb = getSupabase();
  if (!sb) throw new Error("데이터베이스가 연결된 사이트에서만 할 수 있어요.");
  return sb;
}

const fail = (message: string) => new Error(message.includes("forbidden") ? "관리자 권한이 없어요." : message);

export async function previewWithdrawal(userId: string): Promise<WithdrawalPreview> {
  const { data, error } = await client().rpc("admin_withdrawal_preview", { p_user: userId });
  if (error) throw fail(error.message);
  return data as WithdrawalPreview;
}

/** Delete a withdrawn member's uploads. Returns how many are left. */
export async function deleteWithdrawnFiles(paths: string[]): Promise<number> {
  let removed = 0;
  for (let i = 0; i < paths.length; i += 100) {
    // Files the storage rules refuse are skipped without an error, so count what was removed.
    const { data } = await client().storage.from(ORDER_FILES_BUCKET).remove(paths.slice(i, i + 100));
    removed += data?.length ?? 0;
  }
  return paths.length - removed;
}

/** Process a withdrawal. Can't be undone. Returns how many files are still to delete. */
export async function withdrawMember(input: { userId: string; email: string; refundKrw: number; waived: boolean }): Promise<number> {
  const { data, error } = await client().rpc("admin_withdraw_member", {
    p_user: input.userId,
    p_email: input.email,
    p_refund_krw: input.waived ? 0 : input.refundKrw,
    p_waived: input.waived,
  });
  if (error) throw fail(error.message);
  const files = (data as { files: string[] }).files;
  // The account is already closed here: a file problem must not read as a failed withdrawal.
  return deleteWithdrawnFiles(files).catch(() => files.length);
}

export async function listWithdrawals(): Promise<WithdrawalRecord[]> {
  const { data, error } = await client().rpc("admin_withdrawals");
  if (error) throw fail(error.message);
  return (data ?? []) as WithdrawalRecord[];
}
