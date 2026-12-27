export const INSTALL_URL = "https://selfmarketing.ai.kr/app/";
// Published as /app/version.json; installed apps older than `code` show an update card.
// Keep `code` equal to the versionCode of the file being offered.
export const APK = {
  code: 2,
  version: "1.0.1",
  file: "/downloads/marketing-ark-1.0.1.apk",
  sha256: "34ddabcb6966aee0e5a7d854e6b0c29f7e13a4a941200e3f09a007d220b5813e",
};
// Turn on after the public listing has been verified on a non-tester account.
export const PLAY_LIVE = process.env.NEXT_PUBLIC_ARK_PLAY_LIVE === "true";
export const PLAY_URL = "https://play.google.com/store/apps/details?id=kr.ai.selfmarketing.ark";

export function normalizeInvite(value: string | null | undefined) {
  const code = (value ?? "").trim().toUpperCase();
  return /^[0-9A-F]{10}$/.test(code) ? code : "";
}

export function inviteContent(value?: string) {
  const code = normalizeInvite(value);
  const url = INSTALL_URL + (code ? "#r=" + code : "");
  const signup = "/start/?signup=1" + (code ? "#r=" + code : "");
  const text = "사장님, 마케팅방주로 우리 가게 홍보를 시작해 보세요. 손익 계산부터 마케팅 칼럼까지 무료로 이용할 수 있어요." +
    (code ? "\n추천코드 " + code + "로 가입하면 우리 둘 다 1,000P씩 받아요. 첫 주문 완료 시 추천인에게 유상 캐시 사용액의 10%가 추가로 적립돼요." : "") +
    "\n안드로이드 앱 설치" + (PLAY_LIVE ? " · Google Play" : " · 공식 APK 직접 설치");
  return { url, signup, text, message: text + "\n" + url };
}

export function inviteFromHash() {
  if (typeof window === "undefined") return "";
  return normalizeInvite(new URLSearchParams(window.location.hash.slice(1)).get("r"));
}
