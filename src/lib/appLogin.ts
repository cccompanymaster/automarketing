// Kakao/Naver login started in the Android app comes back to /auth/callback/
// with a one-time `?code=` (PKCE). The website itself uses the implicit flow,
// whose tokens arrive in the hash, so a code here always belongs to the app.
// The code is useless without the verifier kept on that phone.

const PACKAGE = "kr.ai.selfmarketing.ark";

/** intent: link that hands the login code to the installed app, or null when this isn't an app login. */
export function appReturnUrl(search: string): string | null {
  const code = new URLSearchParams(search).get("code") ?? "";
  if (!/^[A-Za-z0-9._-]{8,200}$/.test(code)) return null;
  return `intent://login?code=${code}#Intent;scheme=marketingark;package=${PACKAGE};end`;
}
