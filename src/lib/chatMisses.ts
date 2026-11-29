// Questions the consultation chat couldn't answer, collected so the owner can
// turn them into FAQ entries (admin → 챗봇 질문). Only the sentence is stored,
// with anything that looks like an email/phone/account number masked here and
// again in the database function; no user id or IP.

import { getSupabase } from "@/lib/supabase";

/** Mask emails and long digit runs before anything leaves the browser. */
export function maskQuestion(q: string): string {
  return q
    .trim()
    .slice(0, 300)
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[이메일]")
    .replace(/\d[\d .-]{6,}\d/g, "[번호]");
}

export async function logChatMiss(question: string, page: string): Promise<void> {
  const supabase = getSupabase();
  const q = maskQuestion(question);
  if (!supabase || q.length < 2) return;
  try {
    await supabase.rpc("log_chat_miss", { p_question: q, p_page: page.slice(0, 200) });
  } catch {
    /* best effort */
  }
}

export interface ChatMiss {
  question: string;
  times: number;
  lastAt: string;
}

export async function adminChatMisses(days = 30): Promise<ChatMiss[]> {
  const supabase = getSupabase();
  if (!supabase) return [];
  const { data, error } = await supabase.rpc("admin_chat_misses", { p_days: days });
  if (error) throw new Error(error.message);
  return ((data ?? []) as { question: string; times: number; last_at: string }[]).map((r) => ({
    question: r.question,
    times: Number(r.times),
    lastAt: r.last_at,
  }));
}

export async function adminDeleteChatMiss(question: string): Promise<void> {
  const supabase = getSupabase();
  if (!supabase) return;
  const { error } = await supabase.rpc("admin_delete_chat_miss", { p_question: question });
  if (error) throw new Error(error.message);
}
