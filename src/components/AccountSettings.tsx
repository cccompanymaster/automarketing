"use client";

// 계정 설정 card on /mypage, under 내 정보: marketing-consent change (the
// privacy policy promises it can be withdrawn at any time), login-email and
// password change for email members, and how to leave (탈퇴 goes through 고객문의 per 약관 제10조,
// because remaining paid cash has to be refunded first).

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useAuth } from "@/components/AuthProvider";
import { fetchConsents, recordConsents, type ConsentState } from "@/lib/consents";
import { COMPANY } from "@/lib/company";
import { PROVIDER_LABEL } from "@/lib/socialAuth";
import { isEmail } from "@/lib/profile";

const PASSWORD_MIN_LENGTH = 8;

const inputClass =
  "mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100";

function formatDate(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("ko-KR");
}

export function AccountSettings() {
  const { user, updatePassword, changeEmail } = useAuth();
  const [emailOpen, setEmailOpen] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [savingEmail, setSavingEmail] = useState(false);
  const [pendingEmail, setPendingEmail] = useState("");
  const [consents, setConsents] = useState<ConsentState | null>(null);
  const [savingConsent, setSavingConsent] = useState(false);
  const [pwOpen, setPwOpen] = useState(false);
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [savingPw, setSavingPw] = useState(false);

  useEffect(() => {
    let active = true;
    void fetchConsents().then((c) => {
      if (active) setConsents(c);
    });
    return () => {
      active = false;
    };
  }, [user]);

  if (!user) return null;

  // Without a prior record there are no terms/privacy values to carry over,
  // so the switch stays off until the signup record exists (ConsentGate).
  const canToggle = !!consents?.agreedAt;

  const toggleMarketing = async () => {
    if (!consents || !canToggle) return;
    const next = !consents.marketing;
    setSavingConsent(true);
    try {
      // Append-only: a new consent_logs row records the change and its time.
      await recordConsents(
        { terms: consents.terms, privacy: consents.privacy, thirdParty: consents.thirdParty, marketing: next },
        "mypage",
        user.id,
      );
      setConsents({ ...consents, marketing: next, agreedAt: new Date().toISOString() });
      toast.success(next ? "마케팅 정보 수신에 동의했어요." : "마케팅 정보 수신 동의를 철회했어요.");
    } catch {
      toast.error("변경하지 못했어요. 잠시 후 다시 시도해 주세요.");
    } finally {
      setSavingConsent(false);
    }
  };

  const submitEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    const next = newEmail.trim().toLowerCase();
    if (!isEmail(next)) {
      toast.error("이메일 주소 형식을 확인해 주세요.");
      return;
    }
    if (next === user.email.toLowerCase()) {
      toast.error("지금 쓰는 이메일과 같아요.");
      return;
    }
    setSavingEmail(true);
    try {
      await changeEmail(next);
      setPendingEmail(next);
      setNewEmail("");
      setEmailOpen(false);
      toast.success("확인 메일을 보냈어요. 메일의 링크를 눌러야 이메일이 바뀌어요.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "이메일을 바꾸지 못했어요.");
    } finally {
      setSavingEmail(false);
    }
  };

  const submitPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pw.length < PASSWORD_MIN_LENGTH) {
      toast.error(`비밀번호는 ${PASSWORD_MIN_LENGTH}자 이상 입력해 주세요.`);
      return;
    }
    if (pw !== pw2) {
      toast.error("새 비밀번호가 서로 달라요.");
      return;
    }
    setSavingPw(true);
    try {
      await updatePassword(pw);
      setPw("");
      setPw2("");
      setPwOpen(false);
      toast.success("비밀번호를 바꿨어요.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "비밀번호를 바꾸지 못했어요.");
    } finally {
      setSavingPw(false);
    }
  };

  return (
    <section aria-label="계정 설정" className="mt-4 rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
      <h2 className="text-base font-bold text-slate-900">계정 설정</h2>

      <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-slate-100 px-3.5 py-3">
        <div className="min-w-0">
          <p className="text-sm font-medium text-slate-800">마케팅 정보 수신 (선택)</p>
          <p className="mt-0.5 text-xs text-slate-400">
            {consents === null || !consents.agreedAt
              ? "동의 기록을 불러오지 못했어요. 새로고침해 주세요."
              : `${consents.marketing ? "동의함" : "동의 안 함"}${consents.agreedAt ? ` · ${formatDate(consents.agreedAt)} 기준` : ""}`}
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={!!consents?.marketing}
          aria-label="마케팅 정보 수신 동의"
          disabled={!canToggle || savingConsent}
          onClick={toggleMarketing}
          className={`relative h-6 w-11 shrink-0 rounded-full transition disabled:opacity-50 ${consents?.marketing ? "bg-emerald-600" : "bg-slate-300"}`}
        >
          <span
            className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${consents?.marketing ? "left-[22px]" : "left-0.5"}`}
          />
        </button>
      </div>

      {user.provider === "email" && (
        <div className="mt-3 rounded-xl border border-slate-100 px-3.5 py-3">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-800">로그인 이메일</p>
              <p className="mt-0.5 break-all text-xs text-slate-400">{user.email}</p>
            </div>
            {!emailOpen && (
              <button
                type="button"
                onClick={() => setEmailOpen(true)}
                className="flex min-h-9 shrink-0 items-center rounded-lg border border-slate-200 px-3.5 text-xs font-semibold text-slate-600 transition hover:border-emerald-300 hover:text-emerald-700"
              >
                변경
              </button>
            )}
          </div>
          {pendingEmail && !emailOpen && (
            <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
              {pendingEmail}(으)로 확인 메일을 보냈어요. 메일의 링크를 눌러야 바뀌어요. 기존 주소로도 확인 메일이 가면 둘 다 눌러 주세요.
            </p>
          )}
          {emailOpen && (
            <form onSubmit={submitEmail} data-clarity-mask="true" className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-end">
              <label className="flex-1 text-xs font-medium text-slate-600">
                새 이메일
                <input
                  type="email"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  autoComplete="email"
                  required
                  className={inputClass}
                />
              </label>
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={savingEmail}
                  className="rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-800 disabled:opacity-60"
                >
                  {savingEmail ? "보내는 중…" : "확인 메일 보내기"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEmailOpen(false);
                    setNewEmail("");
                  }}
                  className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-500 transition hover:bg-slate-50"
                >
                  취소
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {user.provider === "email" ? (
        <div className="mt-3 rounded-xl border border-slate-100 px-3.5 py-3">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm font-medium text-slate-800">비밀번호</p>
            {!pwOpen && (
              <button
                type="button"
                onClick={() => setPwOpen(true)}
                className="flex min-h-9 items-center rounded-lg border border-slate-200 px-3.5 text-xs font-semibold text-slate-600 transition hover:border-emerald-300 hover:text-emerald-700"
              >
                변경
              </button>
            )}
          </div>
          {pwOpen && (
            <form onSubmit={submitPassword} className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className="text-xs font-medium text-slate-600">
                새 비밀번호
                <input
                  type="password"
                  value={pw}
                  onChange={(e) => setPw(e.target.value)}
                  autoComplete="new-password"
                  minLength={PASSWORD_MIN_LENGTH}
                  required
                  className={inputClass}
                />
              </label>
              <label className="text-xs font-medium text-slate-600">
                새 비밀번호 확인
                <input
                  type="password"
                  value={pw2}
                  onChange={(e) => setPw2(e.target.value)}
                  autoComplete="new-password"
                  minLength={PASSWORD_MIN_LENGTH}
                  required
                  className={inputClass}
                />
              </label>
              <div className="flex gap-2 sm:col-span-2">
                <button
                  type="submit"
                  disabled={savingPw}
                  className="flex-1 rounded-lg bg-emerald-700 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-800 disabled:opacity-60"
                >
                  {savingPw ? "변경 중…" : "비밀번호 변경"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPwOpen(false);
                    setPw("");
                    setPw2("");
                  }}
                  className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-500 transition hover:bg-slate-50"
                >
                  취소
                </button>
              </div>
            </form>
          )}
        </div>
      ) : (
        <p className="mt-3 text-xs text-slate-400">
          {PROVIDER_LABEL[user.provider]} 계정으로 로그인해요. 로그인 이메일과 비밀번호는 해당 서비스에서 바꿀 수 있고, 안내받을 이메일은 위 내 정보의 &lsquo;연락받을 이메일&rsquo;에 적어 주세요.
        </p>
      )}

      <p className="mt-4 text-xs text-slate-400">
        회원 탈퇴는 남은 캐시 환불을 함께 처리해야 해서{" "}
        <a href={COMPANY.kakaoChatUrl} target="_blank" rel="noopener noreferrer" className="font-semibold text-slate-500 underline underline-offset-2">
          카카오톡 상담
        </a>
        으로 요청해 주세요.
      </p>
    </section>
  );
}
