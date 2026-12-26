import { getSupabase } from "./supabase";
import { normalizeInvite } from "./arkInstall";

// Enable only after the ledger migration is installed and the live window set.
const launched = process.env.NEXT_PUBLIC_ARK_REFERRALS === "true";
export async function referralAvailable(code?: string): Promise<boolean> {
  const db = getSupabase();
  if (!launched || !db || (code && !normalizeInvite(code))) return false;
  try {
    const result = await db.rpc("referral_available", { p_code: normalizeInvite(code) || null });
    return !result.error && result.data === true;
  } catch { return false; }
}

export async function myInvite() {
  const db = getSupabase();
  if (!launched || !db) return null;
  try {
    const { data, error } = await db.rpc("my_referral");
    const code = normalizeInvite(typeof data?.code === "string" ? data.code : "");
    return error || !code ? null : { code, joins: Number(data.joins) || 0 };
  } catch { return null; }
}

const key = "ark.signup.invitation.v1";
export function rememberSocialInvite(code?: string) {
  try {
    sessionStorage.removeItem(key);
    if (code) sessionStorage.setItem(key, JSON.stringify({ code: normalizeInvite(code), at: Date.now() }));
  } catch {
    if (code) throw new Error("추천코드를 이어서 적용할 수 없어요. 브라우저의 저장 권한을 확인하거나 이메일로 가입해 주세요.");
  }
}
export function socialInvite(): string {
  try {
    const value = JSON.parse(sessionStorage.getItem(key) || "null");
    const age = Date.now() - Number(value?.at);
    return age >= 0 && age < 30 * 60 * 1000 ? normalizeInvite(value?.code) : "";
  } catch { return ""; }
}
