"use client";

// Admin → 회원: who has admin rights. Grant by email (confirmed members only)
// or from a member row; revoke here. The database refuses removing yourself
// or the last admin.

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { adminAddAdmin, adminListAdmins, adminRemoveAdmin, isEmailLike, type AdminAccount } from "@/lib/adminRoles";
import { isSupabaseConfigured } from "@/lib/supabase";

export function useAdminAccounts() {
  const [admins, setAdmins] = useState<AdminAccount[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(async () => {
    try {
      setAdmins(await adminListAdmins());
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "관리자 목록을 불러오지 못했어요.");
    }
  }, []);
  useEffect(() => {
    if (!isSupabaseConfigured) return; // demo mode: no roles to show
    let alive = true;
    adminListAdmins()
      .then((a) => alive && setAdmins(a))
      .catch((e) => alive && setError(e instanceof Error ? e.message : "관리자 목록을 불러오지 못했어요."));
    return () => {
      alive = false;
    };
  }, []);
  return { admins, error, reload };
}

export async function grantAdmin(email: string, onDone: () => Promise<void> | void): Promise<boolean> {
  if (!window.confirm(`${email} 회원에게 관리자 권한을 줄까요?\n주문·회원 정보·캐시 지급·원고 수정 등 관리자 화면 전체를 쓸 수 있게 돼요.`)) return false;
  try {
    await adminAddAdmin(email);
    toast.success(`${email} 회원을 관리자로 지정했어요. 그 회원이 다시 로그인하면 관리자 메뉴가 보여요.`);
    await onDone();
    return true;
  } catch (e) {
    toast.error(e instanceof Error ? e.message : "관리자로 지정하지 못했어요.");
    return false;
  }
}

export function AdminRoles({ myEmail, admins, error, reload }: { myEmail: string; admins: AdminAccount[] | null; error: string | null; reload: () => Promise<void> }) {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);

  if (!isSupabaseConfigured) {
    return (
      <section className="mt-6 rounded-2xl bg-white p-5 text-sm text-slate-500 shadow-sm ring-1 ring-slate-100">
        관리자 지정은 데이터베이스가 연결된 사이트에서만 할 수 있어요.
      </section>
    );
  }

  const add = async () => {
    const v = email.trim().toLowerCase();
    if (!isEmailLike(v)) {
      toast.error("이메일 형식이 아니에요.");
      return;
    }
    setBusy(true);
    if (await grantAdmin(v, reload)) setEmail("");
    setBusy(false);
  };

  const remove = async (target: string) => {
    if (!window.confirm(`${target} 의 관리자 권한을 해제할까요?`)) return;
    try {
      await adminRemoveAdmin(target);
      toast.success("관리자 권한을 해제했어요.");
      await reload();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "해제하지 못했어요.");
    }
  };

  return (
    <section className="mt-6 overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-100">
      <div className="border-b border-slate-100 px-5 py-3">
        <h2 className="text-sm font-extrabold text-slate-900">관리자 권한 {admins ? `(${admins.length})` : ""}</h2>
        <p className="mt-0.5 text-[11px] text-slate-400">가입하고 이메일 인증을 마친 회원만 지정할 수 있어요. 자기 자신과 마지막 관리자는 해제할 수 없어요.</p>
      </div>
      {error && <p className="px-5 pt-3 text-xs text-rose-600">{error}</p>}
      <ul className="divide-y divide-slate-50">
        {(admins ?? []).map((a) => {
          const me = a.email === myEmail.toLowerCase();
          return (
            <li key={a.email} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-2.5 text-sm">
              <span className="min-w-0 flex-1 break-all font-medium text-slate-800">
                {a.email}
                {me && <span className="ml-1.5 rounded bg-emerald-50 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-700">나</span>}
                {!a.isMember && <span className="ml-1.5 rounded bg-amber-50 px-1.5 py-0.5 text-[11px] font-semibold text-amber-700">가입 전·미인증</span>}
              </span>
              <span className="text-[11px] text-slate-400">
                {new Date(a.addedAt).toLocaleDateString("ko-KR")}
                {a.addedBy ? ` · ${a.addedBy} 지정` : ""}
              </span>
              {!me && (
                <button type="button" onClick={() => void remove(a.email)} className="rounded-lg px-2.5 py-1 text-xs font-semibold text-rose-600 ring-1 ring-rose-200 hover:bg-rose-50">
                  해제
                </button>
              )}
            </li>
          );
        })}
      </ul>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void add();
        }}
        className="flex flex-wrap gap-2 border-t border-slate-100 px-5 py-3"
      >
        <label htmlFor="admin-add-email" className="sr-only">
          관리자로 지정할 회원 이메일
        </label>
        <input
          id="admin-add-email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="회원 이메일"
          className="min-w-0 flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm"
        />
        <button type="submit" disabled={busy || !email.trim()} className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-bold text-white hover:bg-slate-700 disabled:opacity-40">
          관리자로 지정
        </button>
      </form>
    </section>
  );
}
