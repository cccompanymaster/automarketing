"use client";

// Admin → 충전·입금: 입금 자동 확인 — on/off, limit, phone connection details and
// the latest 케이뱅크 notifications. Setup guide: docs/BANK_AUTO_CONFIRM.md.

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import {
  adminBankAuto,
  adminRotateBankToken,
  adminSetBankAuto,
  bankNotifyUrl,
  depositLabel,
  depositReason,
  type BankAuto,
  type DepositStatus,
} from "@/lib/bankAuto";
import { formatKrw } from "@/lib/cash";

const TONE: Record<DepositStatus, string> = {
  credited: "bg-emerald-50 text-emerald-700",
  would_match: "bg-amber-50 text-amber-800",
  unmatched: "bg-slate-100 text-slate-600",
  unclear: "bg-rose-50 text-rose-700",
};
const BTN = "min-h-9 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50";
const when = (iso: string) =>
  new Date(iso).toLocaleString("ko-KR", { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });

async function copy(text: string, label: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(`${label}을(를) 복사했어요.`);
  } catch {
    toast.error("복사하지 못했어요.");
  }
}

export function BankAutoPanel({ onRefresh }: { onRefresh?: () => void }) {
  const [data, setData] = useState<BankAuto | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [max, setMax] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(
    () =>
      adminBankAuto()
        .then((d) => {
          setData(d);
          setFailed(null);
          if (d) setMax(String(d.maxAmount));
        })
        .catch((e: Error) => setFailed(e.message)),
    [],
  );
  useEffect(() => {
    void load();
  }, [load]);

  const run = async (fn: () => Promise<void>, done: string) => {
    setBusy(true);
    try {
      await fn();
      toast.success(done);
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "처리하지 못했어요.");
    } finally {
      setBusy(false);
    }
  };

  if (failed)
    return (
      <p role="alert" className="mt-8 rounded-2xl border border-rose-100 bg-white px-5 py-4 text-sm text-rose-600">
        입금 자동 확인 설정을 불러오지 못했어요. {failed}
      </p>
    );
  if (!data) return null;

  const limit = Number(max.replace(/\D/g, ""));
  const toggle = () => {
    if (!data.autoConfirm && !window.confirm(`금액과 입금자명이 모두 맞는 입금은 ${formatKrw(data.maxAmount)}까지 바로 충전돼요. 켤까요?`)) return;
    void run(() => adminSetBankAuto(!data.autoConfirm, data.maxAmount), data.autoConfirm ? "자동 충전을 껐어요." : "자동 충전을 켰어요.");
  };

  return (
    <section className="mt-8 rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-base font-bold text-slate-900">입금 자동 확인</h2>
        <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${data.autoConfirm ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>
          {data.autoConfirm ? "자동 충전 켜짐" : "시험 모드 (자동 충전 꺼짐)"}
        </span>
        <span className="text-xs text-slate-500">
          {data.lastSeenAt ? `휴대폰 마지막 연결 ${when(data.lastSeenAt)}` : "아직 휴대폰이 연결되지 않았어요"}
        </span>
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            void load();
            onRefresh?.();
          }}
          className={`${BTN} ml-auto`}
        >
          새로고침
        </button>
      </div>
      <p className="mt-2 text-xs leading-relaxed text-slate-500">
        휴대폰에 온 케이뱅크 입금 알림의 금액과 입금자명(예: 홍길동27)이 충전 신청과 모두 맞으면 캐시를 적립해요. 하나라도 다르면 충전하지 않고 메일로 알려드려요.
      </p>

      <div className="mt-4 flex flex-wrap items-end gap-2">
        <button
          type="button"
          disabled={busy || (!data.autoConfirm && !data.tested)}
          onClick={toggle}
          className="min-h-10 rounded-lg bg-emerald-700 px-4 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
        >
          {data.autoConfirm ? "자동 충전 끄기" : "자동 충전 켜기"}
        </button>
        <label className="text-xs font-medium text-slate-500">
          1건당 자동 충전 한도 (원)
          <input
            inputMode="numeric"
            value={max}
            onChange={(e) => setMax(e.target.value)}
            className="mt-1 block min-h-10 w-36 rounded-lg border border-slate-200 px-3 text-sm tabular-nums text-slate-800"
          />
        </label>
        <button
          type="button"
          disabled={busy || !limit || limit === data.maxAmount}
          onClick={() => void run(() => adminSetBankAuto(data.autoConfirm, limit), "한도를 바꿨어요.")}
          className={`${BTN} min-h-10`}
        >
          한도 저장
        </button>
      </div>
      {!data.autoConfirm && !data.tested && (
        <p className="mt-2 text-xs text-amber-700">실제 입금 알림이 충전 신청과 한 번 맞으면 [자동 충전 켜기]를 누를 수 있어요.</p>
      )}

      <details className="mt-4 rounded-xl bg-slate-50 px-4 py-3">
        <summary className="cursor-pointer text-sm font-semibold text-slate-700">휴대폰 연결 정보</summary>
        <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-xs leading-relaxed text-slate-600">
          <li>케이뱅크 앱에서 입출금 알림을 켜고, 휴대폰에 MacroDroid 앱을 설치해 알림 접근을 허용해요.</li>
          <li>새 매크로의 트리거를 [알림 수신]으로 하고 앱은 케이뱅크만 골라요.</li>
          <li>액션은 [HTTP 요청], 방식은 POST로 하고 아래 주소와 헤더를 넣어요.</li>
          <li>본문은 text/plain으로 두고, […] 버튼에서 알림 제목과 알림 내용을 골라 넣어요.</li>
          <li>휴대폰의 배터리 최적화에서 MacroDroid를 제외해요.</li>
        </ol>
        <dl className="mt-3 space-y-2 text-xs">
          {[
            { k: "주소", v: bankNotifyUrl(), shown: bankNotifyUrl() },
            { k: "헤더 이름", v: "x-notify-token", shown: "x-notify-token" },
            { k: "헤더 값", v: data.token, shown: "••••••••••••" },
          ].map((row) => (
            <div key={row.k} className="flex items-center gap-2">
              <dt className="w-16 shrink-0 text-slate-500">{row.k}</dt>
              <dd className="min-w-0 flex-1 break-all font-mono text-slate-700">{row.shown}</dd>
              <button type="button" onClick={() => void copy(row.v, row.k)} className={BTN}>
                복사
              </button>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-xs leading-relaxed text-slate-500">
          헤더 값은 비밀번호와 같아요. 다른 사람에게 보내지 마세요.{" "}
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              if (window.confirm("헤더 값을 새로 만들면 휴대폰에도 새 값을 넣어야 다시 연결돼요. 새로 만들까요?"))
                void run(adminRotateBankToken, "새 헤더 값을 만들었어요. 휴대폰에도 바꿔 넣어 주세요.");
            }}
            className="font-semibold text-slate-700 underline underline-offset-2"
          >
            새 값 만들기
          </button>
        </p>
      </details>

      <h3 className="mt-5 text-sm font-bold text-slate-800">최근 입금 알림</h3>
      {data.deposits.length === 0 ? (
        <p className="mt-2 text-sm text-slate-500">아직 받은 알림이 없어요.</p>
      ) : (
        <ul className="mt-2 divide-y divide-slate-100">
          {data.deposits.map((d) => (
            <li key={d.id} className="py-2.5 text-sm">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="text-xs tabular-nums text-slate-500">{when(d.receivedAt)}</span>
                <span className="font-bold tabular-nums text-slate-800">{d.amount ? formatKrw(d.amount) : "금액 확인 필요"}</span>
                {d.depositor && <span className="text-xs text-slate-600">신청 입금자 {d.depositor}</span>}
                <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${d.reason === "amount_mismatch" ? TONE.would_match : TONE[d.status]}`}>{depositLabel(d)}</span>
                <span className="text-xs text-slate-500">
                  {d.status !== "credited" && d.requestStatus === "confirmed" ? "확인 완료" : depositReason(d)}
                </span>
              </div>
              {d.raw && <p className="mt-1 whitespace-pre-line break-words text-xs text-slate-500">{d.raw}</p>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
