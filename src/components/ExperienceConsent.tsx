"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { CLARITY_ID } from "@/lib/trackingIds";

// Separate from advertising. Enabling screen analysis never switches on an ad pixel.
const key = "cc_clarity_v1";
function subscribe(fn: () => void) {
  window.addEventListener("storage", fn);
  window.addEventListener("cc-choice", fn);
  return () => {
    window.removeEventListener("storage", fn);
    window.removeEventListener("cc-choice", fn);
  };
}
function readChoice() {
  if (!/^(www\.)?selfmarketing\.ai\.kr$/.test(location.hostname)) return "disabled";
  if (navigator.doNotTrack === "1" || (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl) return "disabled";
  // Only a stored, explicit "yes" grants consent. Missing/invalid values are undecided.
  try {
    const stored = localStorage.getItem(key);
    return stored === "yes" || stored === "no" ? stored : null;
  } catch { return "disabled"; }
}
export function ExperienceConsent() {
  const path = usePathname();
  const [saveFailed, setSaveFailed] = useState(false);
  const choice = useSyncExternalStore(subscribe, readChoice, () => "disabled");
  const settings = /^\/privacy\/?$/.test(path);
  const skip = /^\/(?:terms|admin|auth|mypage)(?:\/|$)/.test(path);
  useEffect(() => {
    if (!CLARITY_ID || choice !== "yes" || settings || skip) return;
    if (document.getElementById("experience-loader")) return;
    const script = document.createElement("script");
    script.id = "experience-loader";
    script.src = "/experience.js?v=20261228-consent&project=" + encodeURIComponent(CLARITY_ID);
    // A guarded URL may cause the bootstrap to exit. Let the next eligible route retry.
    script.onload = () => {
      if (!(window as Window & { ccExperienceReady?: boolean }).ccExperienceReady) script.remove();
    };
    script.onerror = () => script.remove();
    document.head.appendChild(script);
  }, [choice, path, settings, skip]);
  // The choice is shown only as a setting on the privacy page.
  if (!CLARITY_ID || skip || choice === "disabled" || !settings) return null;

  const choose = (v: "yes" | "no") => {
    try { localStorage.setItem(key, v); } catch { setSaveFailed(true); return; }
    setSaveFailed(false);
    window.dispatchEvent(new Event("cc-choice"));
    if (v === "no" && choice === "yes") window.location.reload();
  };
  return (
    <aside id="experience-privacy" aria-label="화면 분석 설정" className="mx-auto w-full max-w-3xl px-5 pt-6">
      <div className="rounded-2xl border border-border bg-white p-4 text-sm leading-6 text-slate-800 shadow-lg">
        <strong>화면 분석 설정</strong>
        <p>‘켜기’를 선택한 경우에만 Microsoft Clarity로 공개 화면의 클릭과 스크롤을 분석해요. 입력 내용은 가리며, 언제든지 끌 수 있어요.</p>
        <p role="status">{choice === "yes" ? "화면 분석을 켰어요." : choice === "no" ? "화면 분석을 껐어요." : "아직 선택하지 않았어요. 화면 분석은 꺼져 있어요."}</p>
        <div className="mt-3 flex gap-2">
          {(["yes", "no"] as const).map(value => (
            <button key={value} type="button" aria-pressed={value === choice} disabled={choice === value}
              onClick={() => choose(value)}
              className="min-h-11 flex-1 rounded-xl border border-slate-300 bg-slate-50 font-bold hover:bg-slate-100 disabled:bg-slate-800 disabled:text-white">
              {value === "yes" ? "켜기" : "끄기"}{value === choice ? " ✓" : ""}
            </button>
          ))}
        </div>
        {saveFailed && <p role="alert">선택을 저장하지 못했어요. 브라우저의 사이트 데이터 설정을 확인해 주세요.</p>}
      </div>
    </aside>
  );
}
