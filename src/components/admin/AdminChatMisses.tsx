"use client";

// Admin → 챗봇 질문: what visitors asked that the consultation chat couldn't
// answer (grouped, most asked first). Add an answer to lib/chatFaq.ts, then
// clear the row here.

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { adminChatMisses, adminDeleteChatMiss, type ChatMiss } from "@/lib/chatMisses";

const fmt = (iso: string) =>
  new Date(iso).toLocaleString("ko-KR", { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });

export function AdminChatMisses() {
  const [days, setDays] = useState(30);
  const [rows, setRows] = useState<ChatMiss[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setRows(await adminChatMisses(days));
    } catch (e) {
      setRows([]);
      setError(e instanceof Error ? e.message : "불러오지 못했어요.");
    }
  }, [days]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on open / range change
    void load();
  }, [load]);

  const remove = async (q: string) => {
    try {
      await adminDeleteChatMiss(q);
      setRows((r) => r?.filter((x) => x.question !== q) ?? null);
      toast.success("목록에서 지웠어요.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "지우지 못했어요.");
    }
  };

  return (
    <section className="mt-6 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-100">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900">챗봇이 답하지 못한 질문</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            많이 나온 질문부터 보여요. 답을 정해 주시면 상담 FAQ에 넣고, 반영한 질문은 [반영 완료]로 지우세요. 이메일·번호는 가려서 저장돼요.
          </p>
        </div>
        <select
          value={days}
          onChange={(e) => setDays(Number(e.target.value))}
          aria-label="기간"
          className="min-h-9 rounded-lg border border-slate-200 px-2 text-xs font-semibold text-slate-700"
        >
          <option value={7}>최근 7일</option>
          <option value={30}>최근 30일</option>
          <option value={90}>최근 90일</option>
        </select>
      </div>

      {error && <p className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">{error}</p>}
      {rows === null ? (
        <p className="mt-4 text-sm text-slate-400">불러오는 중…</p>
      ) : rows.length === 0 ? (
        !error && <p className="mt-4 text-sm text-slate-500">아직 쌓인 질문이 없어요.</p>
      ) : (
        <ul className="mt-4 divide-y divide-slate-100">
          {rows.map((r) => (
            <li key={r.question} className="flex items-start justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="whitespace-pre-wrap break-words text-sm text-slate-800">{r.question}</p>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  {r.times}회 · 마지막 {fmt(r.lastAt)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void remove(r.question)}
                className="min-h-8 shrink-0 rounded-lg px-2.5 text-xs font-bold text-slate-600 ring-1 ring-slate-200 hover:bg-emerald-50 hover:text-emerald-800"
              >
                반영 완료
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
