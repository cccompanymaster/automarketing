// Admin page lock: a second password in front of /admin, on top of the admin
// account check. The password itself is never in the repo or the bundle — the
// database keeps only a bcrypt hash (Supabase Vault "admin_lock_hash") and
// admin_unlock() compares it server-side, for admins only, with a short
// lockout after repeated misses. Unlocking is remembered per browser tab
// (sessionStorage) for a few hours.
//
// This hides the dashboard from someone at an admin's already signed-in
// browser; the data itself stays protected by the admin-only RPCs.

import { getSupabase } from "@/lib/supabase";

const KEY = "selfmarketing.admin.unlockedUntil";
export const ADMIN_UNLOCK_HOURS = 8;

export type UnlockResult = "ok" | "wrong" | "locked_out" | "error";

function storageKey(userId: string): string {
  return `${KEY}.${userId}`;
}

export function isAdminUnlocked(userId: string | undefined): boolean {
  if (!getSupabase()) return true; // Stub mode: no backend, no lock.
  if (!userId) return false;
  try {
    const until = Number(sessionStorage.getItem(storageKey(userId)) ?? "0");
    return until > Date.now();
  } catch {
    return false;
  }
}

function rememberUnlock(userId: string): void {
  try {
    sessionStorage.setItem(storageKey(userId), String(Date.now() + ADMIN_UNLOCK_HOURS * 3600_000));
  } catch {
    /* ignore: the gate just asks again next time */
  }
}

export function lockAdmin(userId: string | undefined): void {
  if (!userId) return;
  try {
    sessionStorage.removeItem(storageKey(userId));
  } catch {
    /* ignore */
  }
}

export async function unlockAdmin(userId: string, password: string): Promise<UnlockResult> {
  const supabase = getSupabase();
  if (!supabase) return "ok";
  const { data, error } = await supabase.rpc("admin_unlock", { p_password: password });
  if (error) return /too_many_attempts/i.test(error.message) ? "locked_out" : "error";
  if (data === true) {
    rememberUnlock(userId);
    return "ok";
  }
  return "wrong";
}
