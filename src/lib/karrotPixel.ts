import { KARROT_PIXEL_ID } from "@/lib/trackingIds";

export const AD_CHOICE_KEY = "cc_ad_measure_v1";
const SDK_URL = "https://karrot-pixel.business.daangn.com/karrot-pixel.js";
const PENDING = "ark.karrot.signup.until";
const HOST = "selfmarketing.ai.kr";

type Pixel = {
  init: (id: string) => void;
  track: (event: "ViewPage" | "CompleteRegistration") => void;
};

let loading = false;
let initialized = false;
let lastPage = "";
let pendingUntil = 0;

export function trackingDisabled() {
  return typeof navigator !== "undefined" && (
    navigator.doNotTrack === "1" ||
    (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true
  );
}

export function hasAdConsent() {
  try {
    return typeof window !== "undefined" && !trackingDisabled() && localStorage.getItem(AD_CHOICE_KEY) === "yes";
  } catch { return false; }
}

export function canMeasureSignup() {
  return !!KARROT_PIXEL_ID && hasAdConsent() && window.location.hostname === HOST;
}

// The SDK includes the full URL and referrer. Keep auth codes, referrals,
// forms and payment returns out of both fields, even if loading finishes late.
function safeUrl(url: URL) {
  if (url.hash && !/^#[a-z0-9_-]+$/i.test(url.hash)) return false;
  if (/^\/(?:auth|admin|delivery|account-deletion)(?:\/|$)/i.test(url.pathname)) return false;
  for (const [key, value] of url.searchParams) {
    if (!/^(?:kmckid|utm_(?:source|medium|campaign|content|term|id)|gclid|fbclid|signup|login)$/i.test(key)
      || /@|(?:01[016789][- ]?\d{3,4}[- ]?\d{4})/.test(value)) return false;
  }
  return true;
}

function setPending(until: number) {
  pendingUntil = until;
  try {
    if (until) sessionStorage.setItem(PENDING, String(until));
    else sessionStorage.removeItem(PENDING);
  } catch { /* in-memory fallback */ }
}

/** Called only for a verified first membership. No user or consent id is sent. */
export function confirmedKarrotSignup() {
  if (!canMeasureSignup()) return;
  setPending(Date.now() + 120_000);
  syncKarrot();
}

/** The email/social callback may redirect before or after the consent write.
 * Keep only a short-lived flag until both the route and the SDK are ready. */
export function syncKarrot() {
  if (typeof window === "undefined") return;
  try {
    if (!canMeasureSignup()) {
      setPending(0);
      lastPage = "";
      return;
    }
    if (!pendingUntil) {
      try { pendingUntil = Number(sessionStorage.getItem(PENDING)) || 0; } catch { /* optional */ }
    }
    if (pendingUntil && pendingUntil <= Date.now()) setPending(0);
    const here = new URL(window.location.href);
    const member = /^\/mypage(?:\/|$)/.test(here.pathname);
    if (member) lastPage = "";
    if (!safeUrl(here) || (document.referrer && !safeUrl(new URL(document.referrer)))) {
      lastPage = "";
      return;
    }
    // Never measure private page views. Only the clean post-signup destination
    // may finish a previously confirmed registration.
    if (member && (!pendingUntil || !/^\/mypage\/?$/.test(here.pathname) || here.search || here.hash)) return;
    const pixel = (window as Window & { karrotPixel?: Pixel }).karrotPixel;
    if (!pixel) {
      if (loading) return;
      const script = document.createElement("script");
      script.async = true;
      script.src = SDK_URL;
      script.onload = () => {
        loading = false;
        if ("karrotPixel" in window) syncKarrot();
      };
      script.onerror = () => { loading = false; };
      loading = true;
      document.head.appendChild(script);
      return;
    }
    if (!initialized) {
      pixel.init(KARROT_PIXEL_ID);
      initialized = true;
    }
    if (!member && lastPage !== here.pathname) {
      lastPage = here.pathname;
      pixel.track("ViewPage");
    }
    if (pendingUntil) {
      setPending(0);
      pixel.track("CompleteRegistration");
    }
  } catch { /* A blocked or failed pixel must never interfere with signup. */ }
}
