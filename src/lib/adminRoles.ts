// Admin roles: who may use /admin. The server boundary is public.admin_users
// (is_admin() in every admin RPC). Admins grant or revoke the role from
// admin → 회원; the NEXT_PUBLIC_ADMIN_EMAILS allowlist still works as a
// build-time fallback for the first admin.

import { getSupabase } from "@/lib/supabase";

export interface AdminAccount {
  email: string;
  addedAt: string;
  addedBy: string | null;
  /** Has a confirmed member account (only those can actually use the role). */
  isMember: boolean;
}

/** Whether the signed-in member is an admin according to the database. */
export async function amIAdmin(): Promise<boolean> {
  const supabase = getSupabase();
  if (!supabase) return false;
  const { data, error } = await supabase.rpc("am_i_admin");
  if (error) return false;
  return data === true;
}

export async function adminListAdmins(): Promise<AdminAccount[]> {
  const supabase = getSupabase();
  if (!supabase) return [];
  const { data, error } = await supabase.rpc("admin_list_admins");
  if (error) throw new Error(error.message);
  return ((data ?? []) as { email: string; added_at: string; added_by: string | null; is_member: boolean }[]).map((r) => ({
    email: r.email,
    addedAt: r.added_at,
    addedBy: r.added_by,
    isMember: r.is_member,
  }));
}

export const isEmailLike = (s: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s.trim());

export async function adminAddAdmin(email: string): Promise<void> {
  if (!isEmailLike(email)) throw new Error("이메일 형식이 아니에요.");
  const supabase = getSupabase();
  if (!supabase) throw new Error("데이터베이스가 연결돼 있지 않아요.");
  const { error } = await supabase.rpc("admin_add_admin", { p_email: email.trim() });
  if (error) throw new Error(error.message);
}

export async function adminRemoveAdmin(email: string): Promise<void> {
  const supabase = getSupabase();
  if (!supabase) throw new Error("데이터베이스가 연결돼 있지 않아요.");
  const { error } = await supabase.rpc("admin_remove_admin", { p_email: email });
  if (error) throw new Error(error.message);
}
