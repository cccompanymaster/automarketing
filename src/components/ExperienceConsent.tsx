"use client";

import { useEffect, useSyncExternalStore } from "react";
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
  // No banner: screen analysis is on by default and can be turned off on
  // /privacy (opt-out, noted in the privacy policy). DNT/GPC still turn it off.
  try { return localStorage.getItem(key) || "yes"; } catch { return "disabled"; }
}
export function ExperienceConsent() {
  const path = usePathname();
  const choice = useSyncExternalStore(subscribe, readChoice, () => "disabled");
  const settings = /^\/privacy\/?$/.test(path);
  const skip = /^\/(?:terms|admin|auth|mypage)(?:\/|$)/.test(path);
  useEffect(() => {
    if (!CLARITY_ID || choice !== "yes" || settings || skip) return;
    if (document.getElementById("experience-loader")) return;
    const script = document.createElement("script");
    script.id = "experience-loader";
    script.src = "/experience.js?v=35a65ce302&project=" + encodeURIComponent(CLARITY_ID);
    script.onerror = () => script.remove();
    document.head.appendChild(script);
  }, [choice, path, settings, skip]);
  // The choice is shown only as a setting on the privacy page.
  if (!CLARITY_ID || skip || choice === "disabled" || !settings) return null;

  const choose = (v: "yes" | "no") => {
    try { localStorage.setItem(key, v); } catch { return; }
    window.dispatchEvent(new Event("cc-choice"));
    if (v === "no" && choice === "yes") window.location.reload();
  };
  return (
    <aside id="experience-privacy" aria-label="화면 분석 설정" className="mx-auto w-full max-w-3xl px-5 pt-6">
      <div className="rounded-2xl border border-border bg-white p-4 text-sm leading-6 text-slate-800 shadow-lg">
        <strong>화면 분석 설정</strong>
        <p>더 나은 고객 경험을 위해 Microsoft Clarity로 공개 화면의 클릭과 스크롤을 분석해요. 입력 내용은 가리고, 원하지 않으면 여기서 끌 수 있어요.</p>
        <div className="mt-3 flex gap-2">
          {(["yes", "no"] as const).map(value => (
            <button key={value} type="button" aria-pressed={value === choice} disabled={choice === value}
              onClick={() => choose(value)}
              className="min-h-11 flex-1 rounded-xl border border-slate-300 bg-slate-50 font-bold hover:bg-slate-100 disabled:bg-slate-800 disabled:text-white">
              {value === "yes" ? "켜기" : "끄기"}{value === choice ? " ✓" : ""}
            </button>
          ))}
        </div>
      </div>
    </aside>
  );
}
