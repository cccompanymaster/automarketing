"use client";

// Admin → 회원: close a member's account. Tucked behind each row's ⋯ so it is
// not pressed by accident, and it needs "탈퇴" typed before it runs. The kept
// records of withdrawn members open from the folded list at the bottom.

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import type { AdminMember } from "@/lib/admin";
import {
  deleteWithdrawnFiles,
  fullRefund,
  listWithdrawals,
  previewWithdrawal,
  refundProblem,
  withdrawMember,
  type WithdrawalPreview,
  type WithdrawalRecord,
} from "@/lib/memberWithdrawal";

const CONFIRM_WORD = "탈퇴";
const won = (n: number) => `${n.toLocaleString("ko-KR")}원`;
const cash = (n: number) => `${n.toLocaleString("ko-KR")}캐시`;
const day = (iso: string) => new Date(iso).toLocaleDateString("ko-KR");
const messageOf = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback);

export function MemberMore({ member, onDone }: { member: AdminMember; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <details className="mt-1">
        <summary aria-label={`${member.email} 더보기`} className="inline-flex cursor-pointer list-none rounded px-1.5 text-slate-400 hover:bg-slate-50 hover:text-slate-500 [&::-webkit-details-marker]:hidden">
          ⋯
        </summary>
        <button type="button" onClick={() => setOpen(true)} className="mt-1 whitespace-nowrap text-[11px] text-slate-500 underline underline-offset-2 hover:text-slate-700">
          탈퇴 처리
        </button>
      </details>
      {open && <WithdrawDialog member={member} onClose={() => setOpen(false)} onDone={onDone} />}
    </>
  );
}

function WithdrawDialog({ member, onClose, onDone }: { member: AdminMember; onClose: () => void; onDone: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [state, setState] = useState<WithdrawalPreview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refund, setRefund] = useState("");
  const [waived, setWaived] = useState(false);
  const [word, setWord] = useState("");
  const [busy, setBusy] = useState(false);
  const [filesLeft, setFilesLeft] = useState<number | null>(null);
  const done = filesLeft !== null;

  useEffect(() => {
    ref.current?.showModal();
    let alive = true;
    previewWithdrawal(member.id)
      .then((s) => alive && setState(s))
      .catch((e) => alive && setError(messageOf(e, "회원 정보를 불러오지 못했어요.")));
    return () => {
      alive = false;
    };
  }, [member.id]);

  const close = () => {
    onClose();
    if (done) onDone();
  };

  const refundKrw = Number(refund.replace(/[^\d]/g, ""));
  const problem = state && refundProblem(state.paidCash, refundKrw, waived);
  const ready = !!state && state.blockers.length === 0 && !problem && word.trim() === CONFIRM_WORD;

  const run = async () => {
    if (!state || !ready || busy) return;
    setBusy(true);
    setError(null);
    try {
      setFilesLeft(await withdrawMember({ userId: member.id, email: state.email, refundKrw, waived }));
    } catch (e) {
      setError(messageOf(e, "처리하지 못했어요. 다시 시도해 주세요."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <dialog
      ref={ref}
      aria-labelledby="withdraw-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
      className="m-auto max-h-[90dvh] w-[min(30rem,calc(100vw-2rem))] overflow-y-auto whitespace-normal rounded-2xl bg-white p-5 text-left text-sm text-slate-700 shadow-xl backdrop:bg-slate-900/50 sm:p-6"
    >
      <h2 id="withdraw-title" className="text-lg font-bold text-slate-900">{done ? "탈퇴 처리했어요" : "회원 탈퇴 처리"}</h2>
      <p className="mt-1 break-all text-slate-500">
        {member.email || "이메일 없음"}
        {member.name && ` · ${member.name}`}
      </p>

      {!state && !error && <p className="py-8 text-center text-slate-400">확인하는 중…</p>}

      {state && done && (
        <div role="status" className="mt-4 space-y-3 break-keep leading-relaxed">
          <p>개인정보와 로그인 정보를 지웠어요. 충전·주문 기록은 이름 없이 남고, 보관할 정보는 회원 탭 맨 아래 &lsquo;탈퇴한 회원 기록&rsquo;에 있어요.</p>
          {filesLeft > 0 && (
            <p className="rounded-xl bg-amber-50 p-3 text-amber-900">올린 파일 {filesLeft}개를 아직 못 지웠어요. &lsquo;탈퇴한 회원 기록&rsquo;에서 다시 지워 주세요.</p>
          )}
          {state.requests[0] && (
            <p className="rounded-xl bg-slate-50 p-3">
              이제 회원에게 결과를 알려 주세요: <b className="break-all text-slate-900">{state.requests[0].name} · {state.requests[0].contact}</b>
              <span className="mt-1 block text-xs text-slate-500">신청서에 적힌 연락처는 30일 뒤 자동으로 지워져요.</span>
            </p>
          )}
        </div>
      )}

      {state && !done && (
        <div className="mt-4 space-y-4 break-keep leading-relaxed">
          {state.requests[0] ? (
            <p className="rounded-xl bg-slate-50 p-3">
              탈퇴 신청 <b className="text-slate-900">{state.requests[0].code}</b> · {day(state.requests[0].createdAt)} · {state.requests[0].contact}
            </p>
          ) : (
            <p className="rounded-xl bg-amber-50 p-3 text-amber-900">
              사이트로 들어온 탈퇴 신청이 없어요. 카카오톡이나 전화로 신청받았다면 본인이 맞는지 먼저 확인하세요.
            </p>
          )}

          {state.blockers.length > 0 ? (
            <div className="rounded-xl bg-rose-50 p-3 text-rose-900">
              <p className="font-semibold">먼저 정리할 일이 있어요</p>
              <ul className="mt-1.5 list-disc space-y-1 pl-5">
                {state.blockers.map((b) => (
                  <li key={b}>{b}</li>
                ))}
              </ul>
            </div>
          ) : (
            <>
              <dl className="space-y-2">
                <div>
                  <dt className="font-semibold text-slate-900">지워요</dt>
                  <dd>
                    로그인 정보, 이름·연락처, 동의 기록, 주문 요청 내용, 결과물, 올린 파일 {state.files}개
                    {state.bonusCash > 0 && `, 보너스 ${cash(state.bonusCash)}`}
                  </dd>
                </div>
                <div>
                  <dt className="font-semibold text-slate-900">법에 따라 따로 보관해요</dt>
                  <dd>주문 {state.orders}건, 충전 {state.charges}건의 날짜·금액·입금자명·증빙 정보(5년), 문의 기록(3년)</dd>
                </div>
              </dl>

              {state.paidCash > 0 && (
                <fieldset className="rounded-xl border border-slate-200 p-3">
                  <legend className="px-1 font-semibold text-slate-900">남은 유상 캐시 {cash(state.paidCash)}</legend>
                  <p className="text-xs text-slate-500">
                    부가세까지 더하면 {won(fullRefund(state.paidCash))}이에요. 충전한 지 7일이 지났으면 실제 든 비용만 10%까지 뺄 수 있어요(약관 제8조).
                  </p>
                  <label className="mt-3 block" htmlFor="withdraw-refund">회원에게 보낸 환불 금액</label>
                  <span className="mt-1 flex items-center gap-2">
                    <input
                      id="withdraw-refund"
                      inputMode="numeric"
                      autoComplete="off"
                      disabled={waived}
                      value={waived ? "" : refund}
                      onChange={(e) => setRefund(e.target.value.replace(/[^\d]/g, "").slice(0, 10))}
                      className="num w-full rounded-lg border border-slate-200 px-3 py-2 text-base disabled:bg-slate-50"
                    />
                    원
                  </span>
                  {refund && problem && <p className="mt-1.5 text-xs text-rose-600">{problem}</p>}
                  <label className="mt-3 flex items-start gap-2">
                    <input type="checkbox" checked={waived} onChange={(e) => setWaived(e.target.checked)} className="mt-1" />
                    회원이 환불을 받지 않겠다고 했어요
                  </label>
                </fieldset>
              )}

              <label className="block">
                처리하면 되돌릴 수 없어요. 계속하려면 <b className="text-slate-900">{CONFIRM_WORD}</b>라고 적어 주세요.
                <input
                  value={word}
                  autoComplete="off"
                  onChange={(e) => setWord(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 text-base"
                />
              </label>
            </>
          )}
        </div>
      )}

      {error && <p role="alert" className="mt-4 break-keep rounded-xl bg-rose-50 p-3 text-rose-800">{error}</p>}

      <div className="mt-5 flex justify-end gap-2">
        <button type="button" onClick={close} disabled={busy} className="rounded-lg px-4 py-2.5 font-semibold text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50 disabled:opacity-50">
          닫기
        </button>
        {state && !done && state.blockers.length === 0 && (
          <button type="button" onClick={() => void run()} disabled={!ready || busy} className="rounded-lg bg-rose-600 px-4 py-2.5 font-semibold text-white hover:bg-rose-700 disabled:opacity-40">
            {busy ? "처리하는 중…" : "탈퇴 처리하기"}
          </button>
        )}
      </div>
    </dialog>
  );
}

const RECEIPT: Record<string, string> = { none: "증빙 없음", cash_receipt: "현금영수증", tax_invoice: "세금계산서" };

export function WithdrawnMembers() {
  const [rows, setRows] = useState<WithdrawalRecord[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = () =>
    listWithdrawals()
      .then((r) => {
        setRows(r);
        setError(null);
      })
      .catch((e) => setError(messageOf(e, "기록을 불러오지 못했어요.")));

  const clean = async (r: WithdrawalRecord) => {
    setBusy(r.id);
    const left = await deleteWithdrawnFiles(r.files).catch(() => r.files.length);
    if (left) toast.error(`파일 ${left}개를 지우지 못했어요. 잠시 후 다시 시도해 주세요.`);
    else toast.success("남은 파일을 모두 지웠어요.");
    await load();
    setBusy(null);
  };

  return (
    <details
      onToggle={(e) => {
        if (e.currentTarget === e.target && e.currentTarget.open) void load();
      }}
      className="mt-6 text-xs text-slate-500"
    >
      <summary className="cursor-pointer">탈퇴한 회원 기록</summary>
      {error && <p className="mt-2 text-rose-600">{error}</p>}
      {rows?.length === 0 && <p className="mt-2">아직 탈퇴 처리한 회원이 없어요.</p>}
      <ul className="mt-2 space-y-2">
        {rows?.map((r) => (
          <li key={r.id} className="break-keep rounded-xl bg-white p-4 leading-relaxed ring-1 ring-slate-100">
            <p className="font-semibold text-slate-700">
              {day(r.withdrawnAt)} 탈퇴 · {r.retainUntil.replaceAll("-", ". ")}.까지 보관 후 자동 삭제
            </p>
            <p>
              주문 {r.orders}건 · 충전 {r.charges.length}건 · 유상 {cash(r.paidCash)}
              {r.paidCash > 0 && (r.waived ? " (환불 안 받음)" : ` (${won(r.refundKrw)} 환불)`)} · 보너스 {cash(r.bonusCash)} 소멸
            </p>
            {r.files.length > 0 && (
              <button type="button" disabled={busy === r.id} onClick={() => void clean(r)} className="mt-2 rounded-lg bg-amber-50 px-3 py-1.5 font-semibold text-amber-900 ring-1 ring-amber-200 disabled:opacity-50">
                {busy === r.id ? "지우는 중…" : `남은 파일 ${r.files.length}개 지우기`}
              </button>
            )}
            {r.charges.length + r.inquiries.length > 0 && (
              <details className="mt-2">
                <summary className="cursor-pointer">보관 중인 정보 보기</summary>
                <ul className="mt-1.5 space-y-1.5">
                  {r.charges.map((c, i) => (
                    <li key={`c${i}`} className="break-words">
                      {day(c.createdAt)} 충전 {won(c.amount)} · 입금자 {c.depositor} · {RECEIPT[c.receiptType] ?? c.receiptType}
                      {Object.values(c.receiptInfo).some(Boolean) && ` (${Object.values(c.receiptInfo).filter(Boolean).join(" · ")})`}
                      {c.memo && ` · 메모: ${c.memo}`}
                    </li>
                  ))}
                  {r.inquiries.map((q) => (
                    <li key={q.code} className="whitespace-pre-wrap break-words">
                      {day(q.createdAt)} 문의 {q.code} · {q.topic} · {q.name} · {q.contact}
                      {"\n"}
                      {q.message}
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </li>
        ))}
      </ul>
    </details>
  );
}
