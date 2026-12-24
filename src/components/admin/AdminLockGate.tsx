"use client";

// Password screen in front of the admin dashboard (see lib/adminLock.ts).

import { useState } from "react";
import { SiteHeader } from "@/components/SiteHeader";
import { ADMIN_UNLOCK_HOURS, unlockAdmin } from "@/lib/adminLock";

const MESSAGES = {
  wrong: "비밀번호가 맞지 않아요.",
  locked_out: "여러 번 틀려서 잠시 막혔어요. 10분 뒤에 다시 시도해 주세요.",
  error: "확인하지 못했어요. 잠시 후 다시 시도해 주세요.",
} as const;

export function AdminLockGate({ userId, onUnlock }: { userId: string; onUnlock: () => void }) {
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password) return;
    setBusy(true);
    setMessage(null);
    const result = await unlockAdmin(userId, password);
    setBusy(false);
    if (result === "ok") {
      setPassword("");
      onUnlock();
      return;
    }
    setMessage(MESSAGES[result]);
  };

  return (
    <>
      <SiteHeader />
      <main className="flex flex-1 items-center justify-center bg-slate-50 px-5 py-20">
        <form
          onSubmit={submit}
          data-clarity-mask="true"
          className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <p className="text-3xl" aria-hidden="true">
            🔒
          </p>
          <h1 className="mt-3 text-lg font-bold text-slate-900">관리자 페이지 잠금</h1>
          <p className="mt-1 text-sm text-slate-500">
            관리자 비밀번호를 입력해 주세요. 이 창에서 {ADMIN_UNLOCK_HOURS}시간 동안 유지돼요.
          </p>
          <label className="mt-5 block text-xs font-medium text-slate-600">
            비밀번호
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              autoFocus
              required
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
            />
          </label>
          {message && (
            <p role="alert" className="mt-2 text-xs text-rose-600">
              {message}
            </p>
          )}
          <button
            type="submit"
            disabled={busy}
            className="mt-4 w-full rounded-lg bg-slate-900 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
          >
            {busy ? "확인 중…" : "잠금 해제"}
          </button>
        </form>
      </main>
    </>
  );
}
