"use client";
import { useState, useSyncExternalStore } from "react";
import { hasAdProvider } from "@/lib/adPixels";

const choiceKey = "cc_ad_measure_v1";

function subscribe(notify: () => void) {
  window.addEventListener("storage", notify);
  return () => window.removeEventListener("storage", notify);
}

function getChoice() {
  try { return localStorage.getItem(choiceKey); } catch { return null; }
}

export function AdConsent() {
  const [error, setError] = useState("");
  const choice = useSyncExternalStore(subscribe, getChoice, () => null);
  const choose = (value: "yes" | "no") => {
    try {
      localStorage.setItem(choiceKey, value);
      window.location.reload();
    } catch { setError("선택을 저장하지 못했어요. 브라우저의 사이트 데이터 설정을 확인해 주세요."); }
  };

  return (
    <section id="cc-ad-choice" aria-labelledby="cookie-title" className="mx-auto max-w-3xl px-5 py-8">
      <div className="rounded-3xl border border-border bg-surface p-5 text-sm leading-relaxed text-text [word-break:keep-all]">
        <h2 id="cookie-title" className="flex items-center gap-2 text-lg font-extrabold text-text-strong">
          <svg aria-hidden="true" width="34" height="34" viewBox="0 0 40 40">
            <path d="M23 4A16.5 16.5 0 1 0 36 19q-6 1-7-5-7 0-6-10Z" fill="#ffcf80" stroke="#8d4c23" strokeWidth="1.8" strokeLinejoin="round"/>
            <g fill="#975227">
            <circle cx="12" cy="12" r="2.4"/>
            <circle cx="11" cy="29" r="1.7"/>
            <circle cx="28" cy="28" r="2.4"/>
            <circle cx="21" cy="32" r="1.6"/>
            <circle cx="35" cy="10" r="1.8"/>
            <circle cx="29" cy="5" r="2.1"/>
            </g>
            <g fill="#4b2719">
            <circle cx="13" cy="19" r="1.7"/>
            <circle cx="25" cy="19" r="1.7"/>
            </g>
            <path d="M16.5 22q2.5 4 5 0" stroke="#4b2719" strokeWidth="1.7" fill="none" strokeLinecap="round"/>
            <path d="M9.5 22h2m14 0h2" stroke="#f38d72" strokeWidth="3" strokeLinecap="round"/>
          </svg>
          쿠키 허용
        </h2>
        {!hasAdProvider ? (
          <p className="mt-2">현재 광고 성과 측정용 쿠키는 사용하지 않아요.</p>
        ) : (
          <>
            <p className="mt-2 font-bold text-text-strong">더 나은 고객 경험을 위해 쿠키를 허용해 주세요!</p>
            <p className="mt-1">선택 쿠키로 광고 성과를 확인해요. 거절해도 서비스를 이용할 수 있어요.</p>
            <p className="mt-2" role="status">
              {choice === "yes" ? "현재 동의한 상태예요." : choice === "no" ? "현재 거절한 상태예요." : "아직 선택하지 않았어요."}
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {(["yes", "no"] as const).map(value => (
                <button
                  key={value} type="button" disabled={choice === value} aria-pressed={choice === value}
                  className={`flex min-h-11 items-center justify-center gap-2 rounded-2xl border font-bold hover:border-current focus-visible:outline-2 focus-visible:outline-offset-2 disabled:border-current ${value === "yes" ? "border-primary-200 bg-primary-50 text-primary-900" : "border-border bg-surface-muted text-text-strong"}`}
                  onClick={() => choose(value)}
                >
                  <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d={value === "yes" ? "M2 8l4 4 8-8" : "M3 3l10 10M3 13L13 3"} />
                  </svg>
                  {value === "yes" ? "동의" : "거절"}
                </button>
              ))}
            </div>
            {error && <p className="mt-2 text-red-800" role="alert">{error}</p>}
          </>
        )}
      </div>
    </section>
  );
}
