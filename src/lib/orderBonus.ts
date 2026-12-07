// Order bonus cash: the admin can give the customer of an order free cash
// once per order (admin → 주문). Recorded in the cash ledger as type 'bonus'
// tied to the order, so the customer sees it in their wallet history.
// Free cash is not refundable as cash (terms 제8조).

import { getSupabase } from "@/lib/supabase";

export interface OrderBonus {
  orderId: string;
  amount: number;
  memo: string;
  createdAt: string;
}

export const BONUS_MAX = 1_000_000;
/** One-tap amounts in the admin form. */
export const BONUS_PRESETS = [1_000, 3_000, 5_000, 10_000];

/** 5% of the order, rounded down to 100, as a suggestion (at least 100). */
export function suggestedBonus(orderAmount: number): number {
  return Math.max(100, Math.floor((orderAmount * 0.05) / 100) * 100);
}

export function validateBonus(amount: number): string | null {
  if (!Number.isInteger(amount) || amount < 1) return "보너스 금액을 1캐시 이상으로 입력해 주세요.";
  if (amount > BONUS_MAX) return "보너스는 한 번에 1,000,000캐시까지 줄 수 있어요.";
  return null;
}

// Demo mode (no Supabase): keep grants in memory so the screen can be tried.
const demo = new Map<string, OrderBonus>();

export async function adminOrderBonuses(): Promise<Map<string, OrderBonus>> {
  const supabase = getSupabase();
  if (!supabase) return new Map(demo);
  const { data, error } = await supabase.rpc("admin_order_bonuses");
  if (error) throw new Error(error.message);
  const map = new Map<string, OrderBonus>();
  for (const r of (data ?? []) as { order_id: string; amount: number; memo: string; created_at: string }[]) {
    map.set(r.order_id, { orderId: r.order_id, amount: Number(r.amount), memo: r.memo, createdAt: r.created_at });
  }
  return map;
}

export async function adminGrantOrderBonus(orderId: string, amount: number, memo: string): Promise<OrderBonus> {
  const problem = validateBonus(amount);
  if (problem) throw new Error(problem);
  const bonus: OrderBonus = { orderId, amount, memo: memo.trim(), createdAt: new Date().toISOString() };
  const supabase = getSupabase();
  if (!supabase) {
    if (demo.has(orderId)) throw new Error("이미 보너스를 지급한 주문이에요.");
    demo.set(orderId, bonus);
    return bonus;
  }
  const { error } = await supabase.rpc("admin_grant_order_bonus", { p_order_id: orderId, p_amount: amount, p_memo: memo.trim() || null });
  if (error) throw new Error(error.message);
  return bonus;
}
