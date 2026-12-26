"use client";

// Email + social (Kakao/Naver) signup with terms/privacy consent.
// Fires `signup_start` on mount and `signup_complete` on success, then routes
// to /mypage. Provides a switch to the login view (same screen, no URL change).

import { isSupabaseConfigured } from "@/lib/supabase";
import { stashOAuthReturn } from "@/lib/socialAuth";
import { ExtraProfileFields, type ExtraProfileValue } from "@/components/ExtraProfileFields";
import { normalizePhone } from "@/lib/profile";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  useAuth,
  EmailAlreadyRegisteredError,
  EmailConfirmationRequiredError,
} from "@/components/AuthProvider";
import { SocialLoginButtons, useSocialProviders } from "@/components/SocialLoginButtons";
import {
  ConsentChecklist,
  NO_CONSENT,
  requiredConsentsOk,
  type ConsentValue,
} from "@/components/ConsentChecklist";
import { inviteFromHash, normalizeInvite } from "@/lib/arkInstall";
import { referralAvailable, rememberSocialInvite } from "@/lib/referrals";
import { track } from "@/lib/analytics";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PASSWORD_MIN_LENGTH = 8;

export function SignupForm({
  onSwitchToLogin,
  afterHref,
}: {
  onSwitchToLogin: () => void;
  /** Post-signup destination (e.g. the chosen product's pricing rows). */
  afterHref?: string;
}) {
  const router = useRouter();
  const { signupWithEmail } = useAuth();
  const social = useSocialProviders();
  const [invite, setInvite] = useState<string | null>(null);
  const [program, setProgram] = useState(false);
  const [inviteError, setInviteError] = useState("");
  useEffect(() => {
    let active = true;
    const initial = inviteFromHash();
    void referralAvailable().then(enabled => {
      if (active) {
        setProgram(enabled);
        setInvite(current => current ?? initial);
        if (initial && !enabled) setInviteError("추천코드를 확인할 수 없어요. 잠시 후 다시 시도하거나 코드를 지우고 일반 가입해 주세요.");
      }
    });
    return () => { active = false; };
  }, []);
  const checkInvite = async () => {
    const current = invite ?? inviteFromHash();
    if (!current.trim()) return "";
    const code = normalizeInvite(current);
    if (!code || !(await referralAvailable(code))) {
      const problem = "사용할 수 있는 추천코드인지 확인해 주세요. 코드를 지우면 일반 가입할 수 있어요.";
      setInviteError(problem);
      document.getElementById("signup-invite")?.focus();
      throw new Error(problem);
    }
    setInviteError("");
    return code;
  };

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [extra, setExtra] = useState<ExtraProfileValue>({ phone: "", gender: "", ageRange: "" });
  // Consents are split per PIPA: required ones gate signup, optional ones are
  // recorded but never block it (제22조 — 선택 동의 거부 시 서비스 제한 금지).
  const [agree, setAgree] = useState<ConsentValue>(NO_CONSENT);
  const [submitting, setSubmitting] = useState(false);
  const [confirmSent, setConfirmSent] = useState(false);
  const [fieldError, setFieldError] = useState<{ field: "email" | "password" | "phone"; message: string } | null>(null);

  const failField = (field: "email" | "password" | "phone", message: string) => {
    setFieldError({ field, message });
    toast.error(message);
    document.getElementById(`signup-${field}`)?.focus();
  };

  // The signup view has been reached — mark the start of the signup funnel.
  useEffect(() => {
    track("signup_start");
  }, []);

  const finish = () => {
    track("signup_complete");
    toast.success("가입이 완료되었습니다. 환영합니다!");
    router.push(afterHref ?? "/mypage");
  };

  /** Consent snapshot recorded with the account (audit trail for 제3자 제공). */
  const consents = () => ({ ...agree, agreedAt: new Date().toISOString() });

  const guardConsent = (): boolean => {
    if (!requiredConsentsOk(agree)) {
      toast.error("필수 항목(이용약관·개인정보 수집·이용)에 동의해 주세요.");
      return false;
    }
    return true;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFieldError(null);
    if (!email) {
      failField("email", "이메일을 입력해 주세요.");
      return;
    }
    if (!EMAIL_PATTERN.test(email)) {
      failField("email", "올바른 이메일 주소를 입력해 주세요.");
      return;
    }
    if (!password) {
      failField("password", "비밀번호를 입력해 주세요.");
      return;
    }
    if (password.length < PASSWORD_MIN_LENGTH) {
      failField("password", `비밀번호는 ${PASSWORD_MIN_LENGTH}자 이상 입력해 주세요.`);
      return;
    }
    const phone = normalizePhone(extra.phone);
    if (!phone) {
      failField("phone", "휴대폰 번호를 정확히 입력해 주세요. (예: 010-1234-5678)");
      return;
    }
    if (!guardConsent()) return;
    setSubmitting(true);
    // If Supabase requires email confirmation, the link opens /auth/callback/
    // — park the destination (e.g. the product's order window) for it.
    if (isSupabaseConfigured) stashOAuthReturn({ intent: "signup", next: afterHref });
    try {
      const code = await checkInvite();
      rememberSocialInvite();
      await signupWithEmail(email, password, name || undefined, consents(), { ...extra, phone }, code);
      finish();
    } catch (err) {
      if (err instanceof EmailConfirmationRequiredError) {
        // Not a failure — the account was created and needs email verification.
        setConfirmSent(true);
      } else if (err instanceof EmailAlreadyRegisteredError) {
        toast.info(err.message);
        onSwitchToLogin();
      } else {
        toast.error(err instanceof Error ? err.message : "가입에 실패했습니다.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (confirmSent) {
    return (
      <div className="text-center">
        <div
          className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-3xl"
          aria-hidden="true"
        >
          📩
        </div>
        <h1 className="mt-4 text-2xl font-bold text-slate-900">메일함을 확인해 주세요</h1>
        <p className="mt-3 text-sm leading-relaxed text-slate-600">
          <b className="text-slate-800">{email}</b> 으로 인증 메일을 보냈어요.
          <br />
          메일의 링크를 눌러 인증을 완료하면 로그인할 수 있습니다.
        </p>
        <p className="mt-3 text-xs text-slate-400">
          메일이 보이지 않으면 스팸함을 확인하거나 잠시 후 다시 시도해 주세요.
        </p>
        <button
          type="button"
          onClick={onSwitchToLogin}
          className="mt-6 w-full rounded-xl bg-emerald-700 py-3 text-sm font-semibold text-white transition hover:bg-emerald-800"
        >
          로그인 화면으로
        </button>
      </div>
    );
  }

  return (
    <div>
      <h1 className="text-2xl font-bold text-slate-900">회원가입</h1>
      <p className="mt-2 text-sm text-slate-500">
        몇 가지 정보만 입력하면 바로 시작할 수 있습니다.
      </p>

      {(program || invite || inviteError) && <div className="mt-5 rounded-xl bg-emerald-50 p-4">
        <label htmlFor="signup-invite" className="text-sm font-bold text-emerald-950">추천코드 (선택)</label>
        <input id="signup-invite" autoComplete="off" autoCapitalize="characters" spellCheck={false}
          className="mt-2 w-full rounded-xl border border-emerald-200 bg-white px-3 py-3 text-base uppercase text-slate-900"
          value={invite ?? ""} disabled={submitting} aria-describedby="invite-info"
          onChange={e=>{setInvite(e.target.value.trim().toUpperCase()); setInviteError("");}}
          placeholder="추천코드 10자리" />
        <p className="mt-2 text-xs leading-5 text-emerald-950" id="invite-info">
          {program && "신규 가입 인증과 필수 동의를 완료하면 두 분께 각각 1,000P를 드려요. 첫 주문 완료 시 추천인에게 유상 캐시 사용액의 10%를 더 드려요. 1P는 보너스 1캐시이며 사용 기한은 6개월입니다."}
        </p>
        {inviteError && <p className="mt-2 text-sm text-red-700" role="alert">{inviteError}</p>}
      </div>}

      {/* One-tap signup first — fewer fields, less mobile drop-off. Consents
          ticked below ride along; otherwise ConsentGate asks after login. */}
      {social.providers.length > 0 ? (
        <>
          <div className="mt-6">
            <SocialLoginButtons
              providers={social.providers}
              preview={social.preview}
              intent="signup"
              checkInvite={checkInvite}
              next={afterHref}
              consents={() => (requiredConsentsOk(agree) ? agree : null)}
              onDone={finish}
            />
          </div>

          <div className="my-5 flex items-center gap-3 text-xs text-slate-400">
            <span className="h-px flex-1 bg-slate-100" />
            또는 이메일로 가입
            <span className="h-px flex-1 bg-slate-100" />
          </div>
        </>
      ) : (
        <div className="mt-6" />
      )}

      <form onSubmit={handleSubmit} data-clarity-mask="true" className="space-y-4">
        <div>
          <label htmlFor="signup-name" className="block text-sm font-medium text-slate-700">
            이름 <span className="text-slate-400">(선택)</span>
          </label>
          <input
            id="signup-name"
            type="text"
            autoComplete="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="mt-1.5 w-full rounded-xl border border-slate-200 px-4 py-3 text-base outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
            placeholder="홍길동"
          />
        </div>
        <div>
          <label htmlFor="signup-email" className="block text-sm font-medium text-slate-700">
            이메일
          </label>
          <input
            id="signup-email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-invalid={fieldError?.field === "email" || undefined}
            aria-describedby={fieldError?.field === "email" ? "signup-email-error" : undefined}
            className="mt-1.5 w-full rounded-xl border border-slate-200 px-4 py-3 text-base outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 aria-invalid:border-red-400"
            placeholder="name@example.com"
          />
          {fieldError?.field === "email" && (
            <p id="signup-email-error" className="mt-1.5 text-xs text-red-600">
              {fieldError.message}
            </p>
          )}
        </div>
        <div>
          <label htmlFor="signup-password" className="block text-sm font-medium text-slate-700">
            비밀번호
          </label>
          <input
            id="signup-password"
            type="password"
            autoComplete="new-password"
            required
            minLength={PASSWORD_MIN_LENGTH}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-invalid={fieldError?.field === "password" || undefined}
            aria-describedby={fieldError?.field === "password" ? "signup-password-error" : undefined}
            className="mt-1.5 w-full rounded-xl border border-slate-200 px-4 py-3 text-base outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 aria-invalid:border-red-400"
            placeholder="8자 이상 입력"
          />
          {fieldError?.field === "password" && (
            <p id="signup-password-error" className="mt-1.5 text-xs text-red-600">
              {fieldError.message}
            </p>
          )}
        </div>

        <ExtraProfileFields
          idPrefix="signup"
          value={extra}
          onChange={setExtra}
          phoneError={fieldError?.field === "phone" ? fieldError.message : undefined}
        />

        {/* Consents — required and optional are separated (PIPA 제22조) */}
        <ConsentChecklist value={agree} onChange={setAgree} />

        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-xl bg-emerald-700 py-3 text-sm font-semibold text-white transition hover:bg-emerald-800 disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2"
        >
          {submitting ? "가입 중…" : "이메일로 가입하기"}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-slate-500">
        이미 계정이 있으신가요?{" "}
        <button
          type="button"
          onClick={onSwitchToLogin}
          className="-my-2 px-1 py-2 font-semibold text-emerald-600 hover:underline"
        >
          로그인
        </button>
      </p>

    </div>
  );
}
