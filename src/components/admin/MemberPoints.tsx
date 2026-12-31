"use client";

import { useEffect, useRef, useState } from "react";
import { formatCash } from "@/lib/cash";
import {
  findPointMembers, grantPoints, pointPreview, pointProblem,
  type PointMember, type PointReceipt, type PointRequest, type PointWallet,
} from "@/lib/memberPoints";

const primary = "rounded-xl bg-indigo-600 px-4 py-3 text-sm font-bold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50";
const field = "w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base text-slate-900 outline-offset-2 focus:outline-indigo-600";
const failed = (e: unknown) => e instanceof Error ? e.message : "처리 결과를 확인해 주세요.";

export function PointSearch({ onSelect, adminId }: { onSelect: (m: PointMember) => void; adminId?: string }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<PointMember[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const search = async () => {
    if (busy || query.trim().length < 2) return;
    setError("");
    setResults(null);
    setBusy(true);
    try {
      setResults(await findPointMembers(query));
    } catch (e) {
      setError(failed(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="mt-6 rounded-2xl border border-indigo-100 bg-white p-4 shadow-sm sm:p-5" data-clarity-mask="true">
      <h2 className="font-bold text-slate-900">회원 포인트 지급</h2>
      <p className="mt-1 text-sm text-slate-600">충전 이력이 없어도 지급할 수 있어요. 1P는 보너스 캐시 1C로 적립돼요.</p>
      <form className="mt-4 flex gap-2" onSubmit={(e) => { e.preventDefault(); void search(); }}>
        <input className={field + " min-w-0 flex-1"} aria-label="포인트 지급 회원 검색" type="search" autoComplete="off"
          placeholder="이름, 이메일, 전화번호 2자 이상" value={query} maxLength={100} disabled={busy}
          onChange={(e) => { setQuery(e.target.value); setResults(null); setError(""); }} />
        <button className={primary + " shrink-0"} disabled={busy || query.trim().length < 2}>{busy ? "검색 중…" : "검색"}</button>
      </form>
      {error && <p role="alert" className="mt-3 text-sm text-rose-700">{error}</p>}
      {results && <div className="mt-3 text-sm" aria-live="polite">
        {!results.length && <p>일치하는 회원이 없어요.</p>}
        {results.length > 20 && <p>20명까지만 표시해요. 검색어를 더 자세히 입력해 주세요.</p>}
        {results.slice(0, 20).map(m => (
          <div key={m.id} className="flex items-center justify-between gap-2 border-t border-slate-100 py-3">
            <div className="min-w-0 break-all">
              <p className="font-semibold">{m.name || "이름 미등록"} <span className="font-normal text-slate-600">{m.phone}</span></p>
              <p className="text-slate-600">{m.email}</p>
            </div>
            {adminId === m.id ? <span className="shrink-0 text-slate-500">내 계정</span> :
              <button type="button" className="shrink-0 rounded-xl bg-indigo-50 px-3 py-3 font-bold text-indigo-700 hover:bg-indigo-100"
                onClick={() => onSelect(m)}>포인트 지급</button>}
          </div>
        ))}
      </div>}
    </section>
  );
}

export function PointDialog({ member, onClose, onGranted }: {
  member: PointMember; onClose: () => void; onGranted: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const sending = useRef(false);
  const [wallet, setWallet] = useState<PointWallet>();
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [request, setRequest] = useState<PointRequest>();
  const [receipt, setReceipt] = useState<PointReceipt>();
  const [busy, setBusy] = useState(false);
  const problem = pointProblem(amount, reason);
  useEffect(() => {
    const el = dialog.current;
    el?.showModal();
    let live = true;
    pointPreview(member).then(w => { if (live) setWallet(w); })
      .catch(e => { if (live) setError(failed(e)); });
    return () => { live = false; el?.close(); };
  }, [member]);

  function review() {
    if (!wallet || problem) return;
    setRequest({ user: member.id, email: wallet.email, latest: wallet.latest,
      amount: Number(amount), reason: reason.trim(), request: crypto.randomUUID() });
  }

  async function send() {
    if (!request || receipt || sending.current) return;
    sending.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await grantPoints(request);
      setReceipt(result);
      onGranted();
    } catch (e) {
      // Keep the exact request, including its ID, even when the response was lost.
      setError(failed(e));
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  return (
    <dialog ref={dialog} aria-labelledby="points-title" data-clarity-mask="true"
      onCancel={(e) => { e.preventDefault(); if (!sending.current) onClose(); }}
      className="fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-3xl bg-white p-5 text-sm text-slate-800 shadow-xl backdrop:bg-slate-950/50 sm:p-6">
      <h2 id="points-title" className="text-xl font-bold">{receipt ? "포인트 지급 완료" : request ? "지급 내용을 확인해 주세요" : "포인트 지급"}</h2>
      <div className="mt-4 break-all rounded-xl bg-slate-50 p-4">
        <p className="font-bold">{member.name || "이름 미등록"} <span className="font-normal">{member.phone}</span></p>
        <p>{member.email}</p>
        {wallet && <p className="mt-2 text-slate-600">{receipt ? "지급 직후 잔액" : "보유 캐시"} <b>{formatCash(receipt?.balance ?? wallet.balance)}</b></p>}
      </div>
      {!wallet && !error && <p role="status" className="mt-4">잔액과 지급 내역을 확인하고 있어요…</p>}
      {receipt ? <div role="status" className="my-5 break-words">
        <p className="text-2xl font-bold text-indigo-700">+{receipt.amount.toLocaleString("ko-KR")}P</p>
        <p className="mt-1">{receipt.memo}</p>
        <p className="mt-2 text-slate-600">회원이 마이페이지의 캐시 내역에서 확인할 수 있어요.</p>
      </div> : wallet && <>
        {request ? <div className="my-4 break-words rounded-xl bg-indigo-50 p-4">
          <p className="text-xl font-bold text-indigo-800">+{request.amount.toLocaleString("ko-KR")}P</p>
          <p className="mt-1">지급 후 잔액 {formatCash(wallet.balance + request.amount)}</p>
          <p className="mt-3">지급 사유 · {request.reason}</p>
          <p className="mt-3 text-xs text-indigo-900">지급 후에는 이 화면에서 취소할 수 없어요.</p>
        </div> : <div className="mt-5 space-y-4">
          <label className="block font-semibold">지급 포인트
            <input className={field + " mt-1.5"} inputMode="numeric" autoComplete="off" placeholder="1~1,000,000P"
              value={amount} onChange={e => setAmount(e.target.value)} />
          </label>
          <div className="grid grid-cols-4 gap-1.5">
            {[1000, 5000, 10000, 50000].map(n => <button key={n} type="button"
              aria-pressed={Number(amount) === n} onClick={() => setAmount(String(n))}
              className="rounded-lg bg-slate-100 py-2.5 text-xs font-semibold aria-pressed:bg-indigo-100 aria-pressed:text-indigo-800">
              {n.toLocaleString("ko-KR")}P</button>)}
          </div>
          <label className="block font-semibold">지급 사유
            <input className={field + " mt-1.5"} autoComplete="off" value={reason} onChange={e => setReason(e.target.value)}
              maxLength={80} placeholder="예) 가입 감사 이벤트" />
            <span className="mt-1 block text-xs font-normal text-slate-600">회원에게 공개돼요. 개인정보는 적지 마세요.</span>
          </label>
          {amount && problem && <p className="text-xs text-rose-700">{problem}</p>}
          <div className="border-t border-slate-100 pt-3">
            <h3 className="font-semibold">최근 관리자 지급 내역</h3>
            {!wallet.history.length && <p className="mt-1 text-xs text-slate-500">지급 내역이 없어요.</p>}
            {wallet.history.map(h => <div key={h.id} className="mt-2 break-words text-xs">
              <b className="text-indigo-700">+{h.amount.toLocaleString("ko-KR")}P</b> · {new Date(h.at).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" })} · {h.mine ? "나" : "다른 관리자"}
              <p className="mt-0.5 text-slate-600">{h.memo}</p>
            </div>)}
          </div>
        </div>}
        <p className="mt-4 text-xs leading-5 text-slate-600">1P = 1C · 지급일부터 6개월간 주문에 쓸 수 있는 무상 캐시로, 현금 환불은 불가합니다.</p>
      </>}
      {error && <p role="alert" className="mt-3 text-sm text-rose-700">{error}</p>}
      <div className="mt-5 flex gap-2">
        <button type="button" disabled={busy} className="flex-1 rounded-xl border border-slate-200 py-3 font-semibold"
          onClick={() => request && !receipt && !error ? setRequest(undefined) : onClose()}>
          {receipt || error ? "닫기" : request ? "수정" : "취소"}
        </button>
        {wallet && !receipt && (request
          ? <button type="button" className={primary + " flex-[2]"} disabled={busy} onClick={() => void send()}>
              {busy ? "지급 중…" : error ? "같은 요청 다시 확인" : request.amount.toLocaleString("ko-KR") + "P 지급 확정"}
            </button>
          : <button type="button" className={primary + " flex-[2]"} disabled={!!problem} onClick={review}>지급 내용 확인</button>)}
      </div>
    </dialog>
  );
}
