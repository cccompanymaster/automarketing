// 무통장입금 캐시 충전 (+ 현금영수증 / 세금계산서 요청) — data layer.
// The customer files a request and transfers money to the business account;
// an admin confirms the deposit (admin_confirm_bank_charge), which credits
// cash server-side. Nothing here credits cash on the client.
// Schema: supabase/schema.sql "charge_requests".

import { getSupabase } from "@/lib/supabase";

export type ReceiptType = "none" | "cash_receipt" | "tax_invoice";
export type ChargeRequestStatus = "pending" | "confirmed" | "cancelled";

/** 현금영수증: 휴대폰번호(소득공제) 또는 사업자번호(지출증빙). */
export interface CashReceiptInfo {
  purpose: "income" | "expense";
  number: string;
}

/** 세금계산서 발행 정보 (공급받는자). */
export interface TaxInvoiceInfo {
  /** 회사명(법인명) */
  company: string;
  /** 사업자등록번호 */
  bizNo: string;
  /** 대표자명 */
  ceo: string;
  /** 사업장 주소 */
  address: string;
  /** 업태 */
  bizType: string;
  /** 종목 */
  bizItem: string;
  /** 세금계산서 받을 이메일 */
  email: string;
  /** 담당자명 */
  managerName: string;
  /** 담당자 연락처 */
  managerPhone: string;
}

export const EMPTY_TAX_INFO: TaxInvoiceInfo = {
  company: "",
  bizNo: "",
  ceo: "",
  address: "",
  bizType: "",
  bizItem: "",
  email: "",
  managerName: "",
  managerPhone: "",
};

/** Last tax-invoice details per member, so repeat top-ups don't retype them (this browser only). */
const taxInfoKey = (userId: string) => `selfmarketing.taxInfo.${userId}`;

export function loadSavedTaxInfo(userId: string): TaxInvoiceInfo | null {
  try {
    const raw = localStorage.getItem(taxInfoKey(userId));
    return raw ? { ...EMPTY_TAX_INFO, ...(JSON.parse(raw) as Partial<TaxInvoiceInfo>) } : null;
  } catch {
    return null;
  }
}

export function saveTaxInfo(userId: string, info: TaxInvoiceInfo): void {
  try {
    localStorage.setItem(taxInfoKey(userId), JSON.stringify(info));
  } catch {
    /* ignore */
  }
}

export interface ChargeRequest {
  id: string;
  /** Deposit amount, VAT included (the receipt / tax-invoice basis). */
  amount: number;
  /** Cash credited on confirmation (supply value). */
  cashAmount: number;
  depositor: string;
  receiptType: ReceiptType;
  receiptInfo: Partial<CashReceiptInfo & TaxInvoiceInfo>;
  status: ChargeRequestStatus;
  receiptIssued: boolean;
  adminMemo: string | null;
  createdAt: string;
  processedAt: string | null;
}

export const RECEIPT_LABEL: Record<ReceiptType, string> = {
  none: "발행 안 함",
  cash_receipt: "현금영수증",
  tax_invoice: "세금계산서",
};

export const STATUS_LABEL: Record<ChargeRequestStatus, string> = {
  pending: "입금 확인 중",
  confirmed: "충전 완료",
  cancelled: "취소됨",
};

const digits = (s: string) => s.replace(/\D/g, "");

/** Client-side checks mirroring request_bank_charge (server re-validates). */
export function validateBankCharge(input: {
  amount: number;
  depositor: string;
  receiptType: ReceiptType;
  cash?: CashReceiptInfo;
  tax?: TaxInvoiceInfo;
}): string | null {
  if (!Number.isInteger(input.amount) || input.amount < 1_000 || input.amount > 11_000_000)
    return "충전 캐시는 1,000 ~ 10,000,000 사이로 입력해 주세요.";
  const dep = input.depositor.trim();
  if (!dep) return "입금자명을 입력해 주세요.";
  if (dep.length > 30) return "입금자명은 30자 이내로 입력해 주세요.";
  if (input.receiptType === "cash_receipt") {
    const n = digits(input.cash?.number ?? "");
    if (input.cash?.purpose === "expense" ? n.length !== 10 : n.length < 10 || n.length > 11)
      return input.cash?.purpose === "expense"
        ? "지출증빙용은 사업자등록번호 10자리를 입력해 주세요."
        : "소득공제용은 휴대폰번호를 입력해 주세요.";
  }
  if (input.receiptType === "tax_invoice") {
    const t = input.tax;
    if (!t || !t.company.trim()) return "회사명(법인명)을 입력해 주세요.";
    if (digits(t.bizNo).length !== 10) return "사업자등록번호 10자리를 입력해 주세요.";
    if (!t.ceo.trim()) return "대표자명을 입력해 주세요.";
    if (!t.address.trim()) return "사업장 주소를 입력해 주세요.";
    if (!t.bizType.trim() || !t.bizItem.trim()) return "업태와 종목을 입력해 주세요. (사업자등록증에 적혀 있어요)";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t.email.trim())) return "세금계산서를 받을 이메일을 확인해 주세요.";
    if (!t.managerName.trim()) return "담당자명을 입력해 주세요.";
    const phone = digits(t.managerPhone);
    if (phone.length < 9 || phone.length > 11) return "담당자 연락처를 확인해 주세요.";
  }
  return null;
}

const SERVER_ERRORS: Record<string, string> = {
  login_required: "로그인이 필요합니다.",
  invalid_amount: "충전 금액을 확인해 주세요.",
  invalid_depositor: "입금자명을 확인해 주세요.",
  receipt_number_required: "현금영수증 번호를 입력해 주세요.",
  tax_invoice_info_required: "세금계산서 발행 정보를 모두 입력해 주세요.",
  too_many_pending: "입금 확인 중인 신청이 3건 있어요. 입금하셨다면 확인을 기다려 주시고, 아니면 이전 신청을 취소해 주세요.",
  forbidden: "권한이 없습니다.",
  not_pending: "이미 처리된 신청이에요.",
};

function friendly(message: string | undefined): string {
  const key = Object.keys(SERVER_ERRORS).find((k) => message?.includes(k));
  return key ? SERVER_ERRORS[key] : "처리하지 못했어요. 잠시 후 다시 시도해 주세요.";
}

export async function requestBankCharge(input: {
  amount: number;
  depositor: string;
  receiptType: ReceiptType;
  cash?: CashReceiptInfo;
  tax?: TaxInvoiceInfo;
}): Promise<{ id: string; depositor: string | null }> {
  const problem = validateBankCharge(input);
  if (problem) throw new Error(problem);
  const sb = getSupabase();
  if (!sb) throw new Error("무통장입금 충전은 실제 서비스 환경에서만 신청할 수 있어요.");
  const info =
    input.receiptType === "cash_receipt"
      ? { purpose: input.cash!.purpose, number: digits(input.cash!.number) }
      : input.receiptType === "tax_invoice"
        ? {
            ...Object.fromEntries(Object.entries(input.tax!).map(([k, v]) => [k, String(v ?? "").trim()])),
            bizNo: digits(input.tax!.bizNo),
            managerPhone: digits(input.tax!.managerPhone),
          }
        : {};
  const { data, error } = await sb.rpc("request_bank_charge", {
    p_amount: Math.round(input.amount),
    p_depositor: input.depositor.trim(),
    p_receipt_type: input.receiptType,
    p_receipt_info: info,
  });
  if (error) throw new Error(friendly(error.message));
  // The server issues the depositor name to use ("박찬철27") so the deposit can be
  // matched. null = couldn't read it back; the request itself did go through.
  const id = data as string;
  const { data: row } = await sb.from("charge_requests").select("depositor").eq("id", id).maybeSingle();
  return { id, depositor: (row?.depositor as string | undefined) ?? null };
}

type Row = {
  id: string;
  amount: number;
  cash_amount: number | null;
  depositor: string;
  receipt_type: ReceiptType;
  receipt_info: ChargeRequest["receiptInfo"];
  status: ChargeRequestStatus;
  receipt_issued: boolean;
  admin_memo: string | null;
  created_at: string;
  processed_at: string | null;
};

export async function listMyChargeRequests(): Promise<ChargeRequest[]> {
  const sb = getSupabase();
  if (!sb) return [];
  const { data, error } = await sb
    .from("charge_requests")
    .select("id,amount,cash_amount,depositor,receipt_type,receipt_info,status,receipt_issued,admin_memo,created_at,processed_at")
    .order("created_at", { ascending: false })
    .limit(20);
  if (error) throw new Error("충전 신청 내역을 불러오지 못했어요.");
  return ((data ?? []) as Row[]).map((r) => ({
    id: r.id,
    amount: r.amount,
    cashAmount: r.cash_amount ?? Math.floor((r.amount * 10) / 11),
    depositor: r.depositor,
    receiptType: r.receipt_type,
    receiptInfo: r.receipt_info ?? {},
    status: r.status,
    receiptIssued: r.receipt_issued,
    adminMemo: r.admin_memo,
    createdAt: r.created_at,
    processedAt: r.processed_at,
  }));
}

export async function cancelBankCharge(id: string): Promise<boolean> {
  const sb = getSupabase();
  if (!sb) return false;
  const { data, error } = await sb.rpc("cancel_bank_charge", { p_id: id });
  if (error) throw new Error(friendly(error.message));
  return data === true;
}

// ---- admin --------------------------------------------------------------

export interface AdminChargeRequest extends ChargeRequest {
  userEmail: string | null;
}

export async function adminListChargeRequests(): Promise<AdminChargeRequest[]> {
  const sb = getSupabase();
  if (!sb) return [];
  const { data, error } = await sb.rpc("admin_charge_requests");
  if (error) throw new Error(friendly(error.message));
  return (data ?? []) as AdminChargeRequest[];
}

export async function adminConfirmBankCharge(id: string): Promise<void> {
  const sb = getSupabase();
  if (!sb) return;
  const { error } = await sb.rpc("admin_confirm_bank_charge", { p_id: id });
  if (error) throw new Error(friendly(error.message));
}

export async function adminCancelBankCharge(id: string, memo?: string): Promise<void> {
  const sb = getSupabase();
  if (!sb) return;
  const { error } = await sb.rpc("admin_cancel_bank_charge", { p_id: id, p_memo: memo ?? null });
  if (error) throw new Error(friendly(error.message));
}

export async function adminMarkReceiptIssued(id: string, issued: boolean): Promise<void> {
  const sb = getSupabase();
  if (!sb) return;
  const { error } = await sb.rpc("admin_mark_receipt_issued", { p_id: id, p_issued: issued });
  if (error) throw new Error(friendly(error.message));
}
