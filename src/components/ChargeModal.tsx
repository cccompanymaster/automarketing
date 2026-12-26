"use client";

// Cash top-up modal. The member picks the cash to receive; the payment adds
// 10% VAT on top (cash 100,000 → pay 110,000원). Product prices stay as-is.
// Methods:
// - 무통장입금: files a charge request (+ 현금영수증/세금계산서 request) and shows
//   the business account; an admin confirms the deposit and the server credits
//   cash (lib/bankCharge.ts). Always available with the real backend.
// - 카드 결제: PortOne checkout via the wallet (-> payments.ts); offered once a
//   PG channel is configured. In local stub mode it's the test charge.

import { useModal } from "@/components/useModal";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useWallet } from "@/components/WalletProvider";
import { useAuth } from "@/components/AuthProvider";
import { isPgConfigured } from "@/lib/payments";
import { track } from "@/lib/analytics";
import { isSupabaseConfigured } from "@/lib/supabase";
import { COMPANY } from "@/lib/company";
import {
  EMPTY_TAX_INFO,
  listMyChargeRequests,
  loadSavedTaxInfo,
  requestBankCharge,
  saveTaxInfo,
  type ChargeRequest,
  validateBankCharge,
  type CashReceiptInfo,
  type ReceiptType,
  type TaxInvoiceInfo,
} from "@/lib/bankCharge";
import {
  CHARGE_PRESETS_CASH,
  MAX_CHARGE_CASH,
  MIN_CHARGE_CASH,
  formatCash,
  formatKrw,
  paymentForCash,
  vatApplies,
} from "@/lib/cash";

type Method = "bank" | "card";

/** Smallest preset covering the shortfall, else the shortfall rounded up to 10,000 cash. */
function amountFor(shortfallCash: number): number {
  const preset = CHARGE_PRESETS_CASH.find((p) => p >= shortfallCash);
  if (preset) return preset;
  return Math.min(MAX_CHARGE_CASH, Math.ceil(shortfallCash / 10_000) * 10_000);
}

const INPUT =
  "mt-1.5 h-11 w-full rounded-xl border border-slate-200 px-3.5 text-sm outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100";

async function copy(text: string, label: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(`${label}을(를) 복사했어요.`);
  } catch {
    toast.error("복사하지 못했어요. 직접 입력해 주세요.");
  }
}

/** How the modal was closed — lets an interrupted order decide what to do next. */
export type ChargeOutcome = "charged" | "bank_requested" | "dismissed";

export function ChargeModal({
  open,
  onClose: onCloseProp,
  shortfallCash,
  orderCash,
}: {
  open: boolean;
  onClose: (outcome: ChargeOutcome) => void;
  /** Cash missing for an order in progress — preselects an amount that covers it. */
  shortfallCash?: number;
  /** Total cash of that order, to show what's left after ordering. */
  orderCash?: number;
}) {
  const { charge, loading, balance } = useWallet();
  const { user } = useAuth();
  const methods: Method[] = !isSupabaseConfigured ? ["card"] : isPgConfigured ? ["card", "bank"] : ["bank"];
  const [method, setMethod] = useState<Method>(methods[0]);
  // Cash to receive (VAT excluded); `pay` below is what the member pays.
  const [amount, setAmount] = useState<number>(CHARGE_PRESETS_CASH[0]);

  // 무통장입금 form
  const [depositor, setDepositor] = useState("");
  const [receiptType, setReceiptType] = useState<ReceiptType>("none");
  const [cash, setCash] = useState<CashReceiptInfo>({ purpose: "income", number: "" });
  const [tax, setTax] = useState<TaxInvoiceInfo>(EMPTY_TAX_INFO);
  const [submitting, setSubmitting] = useState(false);
  const [requested, setRequested] = useState<{ pay: number; cash: number; depositor: string | null } | null>(null);
  // Requests still waiting for the owner to confirm the deposit — shown so a
  // customer who already transferred doesn't file a second request.
  const [pendingRequests, setPendingRequests] = useState<ChargeRequest[]>([]);
  const panelRef = useRef<HTMLDivElement>(null);

  const onClose = useCallback(
    () => onCloseProp(requested ? "bank_requested" : "dismissed"),
    [onCloseProp, requested],
  );

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- preset when (re)opened
    if (open && shortfallCash && shortfallCash > 0) setAmount(amountFor(shortfallCash));
  }, [open, shortfallCash]);

  useEffect(() => {
    if (!open) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fresh form each time it opens
    setRequested(null);
    setPendingRequests([]);
    if (isSupabaseConfigured && user) {
      listMyChargeRequests()
        .then((rows) => setPendingRequests(rows.filter((r) => r.status === "pending")))
        .catch(() => {});
    }
    setDepositor((d) => d || user?.name || "");
    // Prefill the last tax-invoice details used on this browser.
    setTax((t) => {
      if (t.company) return t;
      const saved = user ? loadSavedTaxInfo(user.id) : null;
      return saved ?? { ...t, email: t.email || user?.email || "", managerName: t.managerName || user?.name || "" };
    });
    // Only on open / account switch — never on a re-emitted session.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, user?.id]);

  useModal(panelRef, open, onClose);

  if (!open) return null;

  const valid = amount >= MIN_CHARGE_CASH && amount <= MAX_CHARGE_CASH && amount % 10 === 0;
  const pay = paymentForCash(amount || 0);
  const withVat = vatApplies();

  const handleCard = async () => {
    if (!valid) {
      toast.error(`충전 캐시는 ${formatCash(MIN_CHARGE_CASH)} ~ ${formatCash(MAX_CHARGE_CASH)} 사이여야 합니다.`);
      return;
    }
    track("charge_start", { method: "card", value: pay, currency: "KRW" });
    try {
      await charge(pay);
      toast.success(`${formatCash(amount)} 충전되었습니다.`);
      onCloseProp("charged");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "충전에 실패했습니다.");
    }
  };

  const handleBank = async () => {
    const input = { amount: pay, depositor, receiptType, cash, tax };
    const problem = validateBankCharge(input);
    if (problem) {
      toast.error(problem);
      return;
    }
    track("charge_start", { method: "bank", value: pay, currency: "KRW" });
    setSubmitting(true);
    try {
      const { depositor: issued } = await requestBankCharge(input);
      if (receiptType === "tax_invoice" && user) saveTaxInfo(user.id, tax);
      setRequested({ pay, cash: amount, depositor: issued });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "신청하지 못했어요.");
    } finally {
      setSubmitting(false);
    }
  };

  const acct = COMPANY.bankAccount;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="캐시 충전"
      onClick={onClose}
    >
      <div
        ref={panelRef}
        data-clarity-mask="true"
        className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-2xl bg-white p-6 shadow-xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900">캐시 충전</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="rounded-full p-2 text-slate-400 transition hover:bg-slate-100"
          >
            ✕
          </button>
        </div>
        <p className="mt-1 text-xs text-slate-400">
          {withVat
            ? "부가세 10%를 더한 금액을 내요 (1만 캐시 → 11,000원)"
            : "1원 = 1캐시 · 2026년 11월 6일부터는 충전 시 부가세 10%가 더해져요"}
        </p>

        {shortfallCash && shortfallCash > 0 && !requested && (
          <div className="mt-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-900 ring-1 ring-emerald-100">
            <p>
              {orderCash ? <>주문 금액 <b className="num">{formatCash(orderCash)}</b> · </> : null}
              보유 <b className="num">{formatCash(balance)}</b> · 부족 <b className="num">{formatCash(shortfallCash)}</b>
            </p>
            {amount >= shortfallCash ? (
              <p className="mt-1 text-xs">
                {formatCash(amount)}를 충전하면 주문 후 <b className="num">{formatCash(amount - shortfallCash)}</b>가 남아요. 충전이 끝나면
                작성하던 주문서로 돌아가요.
              </p>
            ) : (
              <p className="mt-1 text-xs font-semibold text-rose-700">선택한 금액으로는 부족해요. {formatCash(shortfallCash)} 이상 골라 주세요.</p>
            )}
          </div>
        )}

        {/* ===== 무통장입금: request done → transfer guide ===== */}
        {requested ? (
          <div className="mt-5 space-y-4">
            <div className="rounded-xl bg-emerald-50 px-4 py-4 text-sm text-emerald-900 ring-1 ring-emerald-100">
              <p className="font-bold">충전 신청이 접수됐어요.</p>
              <p className="mt-1 text-xs leading-relaxed">
                아래 계좌로 입금해 주시면 확인 후 캐시가 적립돼요. (영업일 기준 보통 1~2시간, 늦어도 다음 영업일)
              </p>
            </div>
            <div className="divide-y divide-amber-200 rounded-xl bg-amber-50 px-4 text-amber-900 ring-1 ring-amber-200">
              {[
                {
                  k: "보내실 금액",
                  v: formatKrw(requested.pay),
                  raw: String(requested.pay),
                  note:
                    requested.pay > requested.cash
                      ? `${formatKrw(requested.cash)}이 아니에요. ${requested.cash.toLocaleString("ko-KR")}캐시에 부가세 ${formatKrw(requested.pay - requested.cash)}을 더한 금액이에요.`
                      : "이 금액 그대로 보내 주세요.",
                },
                ...(requested.depositor
                  ? [
                      {
                        k: "보내는 분 이름 (받는 통장 표시)",
                        v: requested.depositor,
                        raw: requested.depositor,
                        note: "이름 뒤 숫자까지 똑같이 적어 주세요.",
                      },
                    ]
                  : []),
              ].map((row) => (
                <div key={row.k} className="py-3">
                  <p className="text-xs font-semibold">{row.k}</p>
                  <div className="mt-1 flex items-center justify-between gap-3">
                    <span className="num text-xl font-extrabold">{row.v}</span>
                    <button
                      type="button"
                      onClick={() => copy(row.raw, row.k)}
                      aria-label={`${row.k} 복사`}
                      className="min-h-9 shrink-0 rounded-lg border border-amber-300 bg-white px-3 text-xs font-bold hover:bg-amber-100"
                    >
                      복사
                    </button>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed">{row.note}</p>
                </div>
              ))}
            </div>
            <dl className="divide-y divide-slate-100 rounded-xl ring-1 ring-slate-200">
              {[
                { k: "은행", v: acct.bank },
                { k: "계좌번호", v: acct.number, copy: acct.number.replace(/\D/g, "") },
                { k: "예금주", v: acct.holder },
                { k: "들어올 캐시", v: formatCash(requested.cash) },
              ].map((row) => (
                <div key={row.k} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                  <dt className="text-slate-500">{row.k}</dt>
                  <dd className="flex items-center gap-2 font-bold text-slate-900">
                    <span className="num">{row.v}</span>
                    {row.copy && (
                      <button
                        type="button"
                        onClick={() => copy(row.copy!, row.k)}
                        className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-500 hover:bg-slate-50"
                      >
                        복사
                      </button>
                    )}
                  </dd>
                </div>
              ))}
            </dl>
            <p className="text-[11px] leading-relaxed text-slate-400">
              {requested.depositor
                ? "금액이나 이름을 다르게 보내셨다면 확인이 늦어질 수 있어요."
                : "보내실 입금자명은 마이페이지의 충전 신청 내역에서 확인해 주세요."}{" "}
              신청 내역과 취소는 마이페이지에서 볼 수 있어요.{" "}
              <a href={COMPANY.kakaoChatUrl} target="_blank" rel="noopener noreferrer" className="font-semibold text-slate-600 underline underline-offset-2">
                입금 확인 문의 (카카오톡)
              </a>
            </p>
            <button type="button" onClick={onClose} className="w-full rounded-xl bg-slate-900 py-3.5 text-sm font-semibold text-white hover:bg-slate-800">
              확인
            </button>
          </div>
        ) : (
          <>
            {methods.length > 1 && (
              <div className="mt-4 flex rounded-xl bg-slate-100 p-1" role="tablist" aria-label="결제 방법">
                {methods.map((m) => (
                  <button
                    key={m}
                    type="button"
                    role="tab"
                    aria-selected={method === m}
                    onClick={() => setMethod(m)}
                    className={`min-h-10 flex-1 rounded-lg text-sm font-semibold transition ${
                      method === m ? "bg-white text-emerald-800 shadow-sm" : "text-slate-500"
                    }`}
                  >
                    {m === "card" ? "카드 결제" : "무통장입금"}
                  </button>
                ))}
              </div>
            )}

            <div className="mt-5 grid grid-cols-3 gap-2">
              {CHARGE_PRESETS_CASH.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setAmount(p)}
                  aria-pressed={amount === p}
                  className={`rounded-xl border py-2.5 text-sm font-semibold transition ${
                    amount === p
                      ? "border-emerald-500 bg-emerald-50 text-emerald-700"
                      : "border-slate-200 text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  {(p / 10000).toLocaleString("ko-KR")}만 캐시
                  {withVat && (
                    <span className="block text-[11px] font-medium text-slate-500">
                      {formatKrw(paymentForCash(p))} {method === "bank" ? "입금" : "결제"}
                    </span>
                  )}
                </button>
              ))}
            </div>

            <div className="mt-3">
              <label htmlFor="charge-amount" className="block text-xs font-medium text-slate-500">
                직접 입력 (받을 캐시)
              </label>
              <input
                id="charge-amount"
                type="number"
                inputMode="numeric"
                min={MIN_CHARGE_CASH}
                max={MAX_CHARGE_CASH}
                step={1000}
                value={amount}
                onChange={(e) => setAmount(Math.floor((Number(e.target.value) || 0) / 10) * 10)}
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-4 py-3 text-right text-sm outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
              />
            </div>

            <dl className="mt-4 space-y-1.5 rounded-xl bg-slate-50 px-4 py-3 text-sm">
              <div className="flex items-center justify-between">
                <dt className="text-slate-500">받는 캐시</dt>
                <dd className="font-extrabold text-emerald-600">{formatCash(amount || 0)}</dd>
              </div>
              {withVat && (
                <div className="flex items-center justify-between">
                  <dt className="text-slate-500">부가세 (10%)</dt>
                  <dd className="font-semibold text-slate-600">{formatKrw(pay - (amount || 0))}</dd>
                </div>
              )}
              <div className="flex items-center justify-between border-t border-slate-200 pt-1.5">
                <dt className="font-semibold text-slate-700">{method === "bank" ? "보내실 금액" : "결제 금액"}</dt>
                <dd className="text-lg font-extrabold text-slate-900">{formatKrw(pay)}</dd>
              </div>
            </dl>

            {method === "bank" && pendingRequests.length > 0 && (
              <div role="status" className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-xs leading-relaxed text-amber-900 ring-1 ring-amber-100">
                <p className="font-bold">입금 확인 중인 신청이 있어요</p>
                <ul className="mt-1 space-y-0.5">
                  {pendingRequests.map((r) => (
                    <li key={r.id}>
                      보내실 금액 <b>{formatKrw(r.amount)}</b> · 이름 <b>{r.depositor}</b> ·{" "}
                      {new Date(r.createdAt).toLocaleString("ko-KR", { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" })}
                    </li>
                  ))}
                </ul>
                <p className="mt-1.5">
                  이미 입금하셨다면 새로 신청하지 않아도 돼요. 입금이 확인되면 캐시가 자동으로 들어와요.{" "}
                  <a href={COMPANY.kakaoChatUrl} target="_blank" rel="noopener noreferrer" className="font-semibold underline underline-offset-2">
                    빠른 확인 요청 (카카오톡)
                  </a>
                </p>
              </div>
            )}

            {method === "bank" ? (
              <div className="mt-4 space-y-4">
                <div>
                  <label htmlFor="charge-depositor" className="block text-xs font-medium text-slate-500">
                    입금자명
                  </label>
                  <input
                    id="charge-depositor"
                    value={depositor}
                    maxLength={30}
                    onChange={(e) => setDepositor(e.target.value)}
                    placeholder="통장에 찍히는 이름 (예: 홍길동)"
                    aria-describedby="charge-depositor-help"
                    className={INPUT}
                  />
                  <p id="charge-depositor-help" className="mt-1 text-[11px] leading-relaxed text-slate-500">
                    신청하면 이름 뒤에 숫자가 붙은 입금자명을 알려드려요. (예: 홍길동27)
                  </p>
                </div>

                <fieldset>
                  <legend className="text-xs font-medium text-slate-500">증빙 서류</legend>
                  <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                    {(["none", "cash_receipt", "tax_invoice"] as ReceiptType[]).map((t) => (
                      <label
                        key={t}
                        className="flex min-h-10 cursor-pointer items-center justify-center rounded-lg border border-slate-200 px-1 text-center text-xs font-semibold text-slate-600 has-[:checked]:border-emerald-500 has-[:checked]:bg-emerald-50 has-[:checked]:text-emerald-800 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-emerald-400"
                      >
                        <input
                          type="radio"
                          name="receipt-type"
                          value={t}
                          checked={receiptType === t}
                          onChange={() => setReceiptType(t)}
                          className="sr-only"
                        />
                        {t === "none" ? "필요 없음" : t === "cash_receipt" ? "현금영수증" : "세금계산서"}
                      </label>
                    ))}
                  </div>
                </fieldset>

                {receiptType === "cash_receipt" && (
                  <div className="space-y-2 rounded-xl bg-slate-50 p-3">
                    <div className="flex gap-3 text-xs text-slate-600">
                      {(["income", "expense"] as const).map((p) => (
                        <label key={p} className="flex items-center gap-1.5">
                          <input
                            type="radio"
                            name="cash-purpose"
                            checked={cash.purpose === p}
                            onChange={() => setCash({ purpose: p, number: "" })}
                          />
                          {p === "income" ? "소득공제용 (개인)" : "지출증빙용 (사업자)"}
                        </label>
                      ))}
                    </div>
                    <label htmlFor="cash-number" className="sr-only">
                      {cash.purpose === "income" ? "휴대폰번호" : "사업자등록번호"}
                    </label>
                    <input
                      id="cash-number"
                      inputMode="numeric"
                      value={cash.number}
                      onChange={(e) => setCash({ ...cash, number: e.target.value })}
                      placeholder={cash.purpose === "income" ? "휴대폰번호 (010-0000-0000)" : "사업자등록번호 (000-00-00000)"}
                      className={INPUT}
                    />
                  </div>
                )}

                {receiptType === "tax_invoice" && (
                  <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-3">
                    {(
                      [
                        { k: "company", label: "회사명(법인명)", ph: "○○식당", full: true },
                        { k: "bizNo", label: "사업자등록번호", ph: "000-00-00000" },
                        { k: "ceo", label: "대표자명", ph: "홍길동" },
                        { k: "address", label: "사업장 주소", ph: "사업자등록증의 사업장 소재지", full: true },
                        { k: "bizType", label: "업태", ph: "예: 서비스업" },
                        { k: "bizItem", label: "종목", ph: "예: 광고대행업" },
                        { k: "email", label: "세금계산서 이메일", ph: "tax@example.com", full: true },
                        { k: "managerName", label: "담당자명", ph: "홍길동" },
                        { k: "managerPhone", label: "담당자 연락처", ph: "010-0000-0000" },
                      ] as { k: keyof TaxInvoiceInfo; label: string; ph: string; full?: boolean }[]
                    ).map((f) => (
                      <div key={f.k} className={f.full ? "col-span-2" : ""}>
                        <label htmlFor={`tax-${f.k}`} className="block text-[11px] font-medium text-slate-500">
                          {f.label}
                        </label>
                        <input
                          id={`tax-${f.k}`}
                          value={tax[f.k] ?? ""}
                          maxLength={f.k === "email" || f.k === "address" ? 100 : 40}
                          inputMode={
                            f.k === "bizNo" ? "numeric" : f.k === "managerPhone" ? "tel" : f.k === "email" ? "email" : undefined
                          }
                          onChange={(e) => setTax({ ...tax, [f.k]: e.target.value })}
                          placeholder={f.ph}
                          className={`${INPUT} mt-1 h-10`}
                        />
                      </div>
                    ))}
                    <p className="col-span-2 text-[11px] leading-relaxed text-slate-400">
                      사업자등록증과 같게 적어 주세요. 입금액(부가세 포함) 기준으로 입금 확인 후 발행하고, 다음 충전 때는 이
                      정보가 자동으로 채워져요.
                    </p>
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleBank}
                  disabled={submitting || !valid}
                  className="w-full rounded-xl bg-emerald-600 py-3.5 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
                >
                  {submitting ? "신청 중…" : `${formatKrw(pay)} 무통장입금 신청`}
                </button>
                <p className="text-center text-[11px] text-slate-400">
                  입금 계좌: {acct.bank} {acct.number} ({acct.holder})
                </p>
              </div>
            ) : (
              <>
                <button
                  type="button"
                  onClick={handleCard}
                  disabled={loading || !valid}
                  className="mt-5 w-full rounded-xl bg-emerald-600 py-3.5 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
                >
                  {loading ? "처리 중…" : `${formatKrw(pay)} 결제하고 충전하기`}
                </button>
                {!isSupabaseConfigured && (
                  <p className="mt-3 text-center text-[11px] text-slate-400">
                    {/* TODO(payment): local stub mode — no real money moves. */}
                    개발용 테스트 충전입니다. 실제 결제는 이루어지지 않습니다.
                  </p>
                )}
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
