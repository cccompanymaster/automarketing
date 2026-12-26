"use client";
import { rememberSocialInvite } from "@/lib/referrals";

// Kakao / Naver login buttons (only the providers enabled for this build).
// Real mode redirects away and finishes on /auth/callback; stub mode fakes a
// session and calls onDone right here.

import { toast } from "sonner";
import { useAuth } from "@/components/AuthProvider";
import { stashPendingConsents, takePendingConsents, type ConsentChoice } from "@/lib/consents";
import { isSupabaseConfigured } from "@/lib/supabase";
import { useEffect, useState } from "react";
import {
  ALL_SOCIAL_PROVIDERS,
  ENABLED_SOCIAL_PROVIDERS,
  readSocialPreview,
  stashOAuthReturn,
  type SocialProvider,
} from "@/lib/socialAuth";

/**
 * Providers to show. Starts from the build flags (what the static HTML was
 * rendered with) and widens to all providers after mount when the owner's
 * ?social_preview=on test mode is set in this browser.
 */
export function useSocialProviders(): { providers: SocialProvider[]; preview: boolean } {
  const [state, setState] = useState({ providers: ENABLED_SOCIAL_PROVIDERS, preview: false });
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reads a browser-only test flag after hydration
    if (readSocialPreview()) setState({ providers: ALL_SOCIAL_PROVIDERS, preview: true });
  }, []);
  return state;
}

// Each provider's login-button guide is part of its terms (Naver's review
// rejects deviations): fixed background colors, the official symbol rather
// than a typed letter or emoji, and a label smaller than the symbol.
const STYLE: Record<SocialProvider, { name: string; className: string; mark: React.ReactNode }> = {
  kakao: {
    name: "카카오",
    // Kakao: #FEE500 background, black speech-bubble symbol, 85% black label.
    className: "bg-[#FEE500] text-black/85 focus-visible:ring-yellow-500",
    mark: (
      <svg aria-hidden="true" viewBox="0 0 24 24" className="h-[18px] w-[18px] shrink-0" fill="#000">
        <path d="M12 3C6.48 3 2 6.58 2 11c0 2.83 1.84 5.31 4.6 6.72l-.94 3.44c-.08.3.26.54.52.37l4.12-2.72c.56.08 1.13.12 1.7.12 5.52 0 10-3.58 10-8S17.52 3 12 3Z" />
      </svg>
    ),
  },
  naver: {
    name: "네이버",
    // Naver BI: #03A94D background, white N logotype (min 16px), white label.
    className: "bg-[#03A94D] text-white focus-visible:ring-green-600",
    mark: (
      <svg aria-hidden="true" viewBox="0 0 24 24" className="h-[16px] w-[16px] shrink-0" fill="#fff">
        <path d="M16.273 12.845 7.376 0H0v24h7.726V11.156L16.624 24H24V0h-7.727v12.845Z" />
      </svg>
    ),
  },
  google: {
    name: "Google",
    // Google brand guide: white button, 1px #747775 border, four-color G mark.
    className: "border border-[#747775] bg-white text-[#1F1F1F] focus-visible:ring-blue-500",
    mark: (
      <svg aria-hidden="true" viewBox="0 0 48 48" className="h-[18px] w-[18px] shrink-0">
        <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
        <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
        <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
        <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
      </svg>
    ),
  },
};

export function SocialLoginButtons({
  providers,
  preview = false,
  intent,
  next,
  consents,
  checkInvite,
  onDone,
}: {
  /** From useSocialProviders() in the parent form. */
  providers: SocialProvider[];
  /** Owner test mode is on — show a small notice. */
  preview?: boolean;
  intent: "signup" | "login";
  /** Site-relative destination after login. */
  next?: string;
  /**
   * Signup only: consents already ticked on the form, parked across the
   * redirect and recorded by ConsentGate. Null (required ones not ticked) is
   * fine — ConsentGate then asks after login instead.
   */
  consents?: () => ConsentChoice | null;
  checkInvite?: () => Promise<string>;
  /** Stub mode only — real mode leaves the page. */
  onDone?: () => void;
}) {
  const { loginWithSocial } = useAuth();

  const start = async (provider: SocialProvider) => {
    try {
      rememberSocialInvite(await checkInvite?.());
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "추천코드를 확인해 주세요.");
      return;
    }
    const choice = consents?.() ?? null;
    if (isSupabaseConfigured) {
      takePendingConsents();
      if (choice) stashPendingConsents(choice);
      stashOAuthReturn({ intent, next });
    }
    try {
      await loginWithSocial(provider);
      if (!isSupabaseConfigured) onDone?.();
    } catch (err) {
      takePendingConsents();
      rememberSocialInvite();
      toast.error(err instanceof Error ? err.message : "로그인을 시작하지 못했습니다.");
    }
  };

  const verb = intent === "signup" ? "로 가입하기" : "로 로그인";

  return (
    <div className="space-y-2.5">
      {providers.map((p) => (
        <button
          key={p}
          type="button"
          onClick={() => void start(p)}
          // gap-2 = the 8px logo-to-label spacing both guides specify; the
          // 14px label stays smaller than the 16–18px symbol as Naver requires.
          className={`flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold transition hover:brightness-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 ${STYLE[p].className}`}
        >
          {STYLE[p].mark}
          {STYLE[p].name}
          {verb}
        </button>
      ))}
      {preview && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-center text-[11px] leading-relaxed text-amber-700">
          테스트 모드: 이 브라우저에서만 모든 간편로그인 버튼이 보여요.
          <br />
          끄려면 주소 끝에 <b>?social_preview=off</b> 를 붙여 여세요.
        </p>
      )}
    </div>
  );
}
