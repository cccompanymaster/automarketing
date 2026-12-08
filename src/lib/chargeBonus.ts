// Charge bonus cash: the admin can give a member free cash once per charge
// (admin → 충전·입금, e.g. "10만 원 충전하면 5% 더"). Recorded in the cash
// ledger as type 'bonus' tied to the charge, so the member sees it in their
// wallet history. Free cash is not refundable as cash (terms 제8조).

import { getSupabase } from "@/lib/supabase";

export interface ChargeBonus {
  chargeId: string;
  amount: number;
  memo: string;
  createdAt: string;
}

export const BONUS_MAX = 1_000_000;
/** One-tap rates of the charge amount in the admin form. */
export const BONUS_RATES = [0.03, 0.05, 0.1];

/** A rate of the charge, rounded down to 100 (at least 100). */
export function bonusFor(chargeAmount: number, rate: number): number {
  return Math.max(100, Math.floor((chargeAmount * rate) / 100) * 100);
}

export function validateBonus(amount: number): string | null {
  if (!Number.isInteger(amount) || amount < 1) return "보너스 금액을 1캐시 이상으로 입력해 주세요.";
  if (amount > BONUS_MAX) return "보너스는 한 번에 1,000,000캐시까지 줄 수 있어요.";
  return null;
}

// Demo mode (no Supabase): keep grants in memory so the screen can be tried.
const demo = new Map<string, ChargeBonus>();

export async function adminChargeBonuses(): Promise<Map<string, ChargeBonus>> {
  const supabase = getSupabase();
  if (!supabase) return new Map(demo);
  const { data, error } = await supabase.rpc("admin_charge_bonuses");
  if (error) throw new Error(error.message);
  const map = new Map<string, ChargeBonus>();
  for (const r of (data ?? []) as { charge_id: string; amount: number; memo: string; created_at: string }[]) {
    map.set(r.charge_id, { chargeId: r.charge_id, amount: Number(r.amount), memo: r.memo, createdAt: r.created_at });
  }
  return map;
}

export async function adminGrantChargeBonus(chargeId: string, amount: number, memo: string): Promise<ChargeBonus> {
  const problem = validateBonus(amount);
  if (problem) throw new Error(problem);
  const bonus: ChargeBonus = { chargeId, amount, memo: memo.trim(), createdAt: new Date().toISOString() };
  const supabase = getSupabase();
  if (!supabase) {
    if (demo.has(chargeId)) throw new Error("이미 보너스를 지급한 충전이에요.");
    demo.set(chargeId, bonus);
    return bonus;
  }
  const { error } = await supabase.rpc("admin_grant_charge_bonus", { p_charge_id: chargeId, p_amount: amount, p_memo: memo.trim() || null });
  if (error) throw new Error(error.message);
  return bonus;
}
