import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DELETION_TOPIC } from "@/lib/inquiry";

const rpc = vi.fn();
const remove = vi.fn();
vi.mock("@/lib/supabase", () => ({
  isSupabaseConfigured: true,
  getSupabase: () => ({ rpc, storage: { from: () => ({ remove }) } }),
}));

const { fullRefund, minRefund, refundProblem, withdrawMember } = await import("@/lib/memberWithdrawal");
const read = (p: string) => readFileSync(p, "utf8");

beforeEach(() => {
  rpc.mockReset();
  remove.mockReset();
});

describe("탈퇴 환불 금액", () => {
  it("allows the full amount with VAT down to a 10% deduction", () => {
    expect(fullRefund(20_000)).toBe(22_000);
    expect(minRefund(20_000)).toBe(18_000);
    expect(refundProblem(20_000, 22_000, false)).toBeNull();
    expect(refundProblem(20_000, 18_000, false)).toBeNull();
    expect(refundProblem(20_000, 22_001, false)).toContain("22,000원");
    expect(refundProblem(20_000, 17_999, false)).toContain("18,000원");
    expect(refundProblem(20_000, 0, false)).not.toBeNull();
  });

  it("asks for nothing when there is no paid cash or the member waived it", () => {
    expect(refundProblem(0, 0, false)).toBeNull();
    expect(refundProblem(20_000, 0, true)).toBeNull();
  });
});

describe("탈퇴 처리", () => {
  const input = { userId: "u", email: "a@b.kr", refundKrw: 5_000, waived: true };

  it("sends no refund when waived and counts files the storage skipped", async () => {
    rpc.mockResolvedValue({ data: { files: ["u/1.jpg", "u/2.jpg"] }, error: null });
    remove.mockResolvedValue({ data: [{ name: "u/1.jpg" }], error: null });
    await expect(withdrawMember(input)).resolves.toBe(1);
    expect(rpc).toHaveBeenCalledWith("admin_withdraw_member", { p_user: "u", p_email: "a@b.kr", p_refund_krw: 0, p_waived: true });
  });

  it("does not report a closed account as failed when file cleanup fails", async () => {
    rpc.mockResolvedValue({ data: { files: ["u/1.jpg"] }, error: null });
    remove.mockRejectedValue(new Error("network"));
    await expect(withdrawMember(input)).resolves.toBe(1);
  });

  it("shows the server's reason and leaves files alone when refused", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "진행 중인 주문이 1건 있어요." } });
    await expect(withdrawMember(input)).rejects.toThrow("진행 중인 주문");
    expect(remove).not.toHaveBeenCalled();
  });
});

describe("탈퇴 신청 경로", () => {
  it("keeps a way out for members (전자상거래법, Google Play)", () => {
    expect(read("src/components/AccountSettings.tsx")).toContain('href="/account-deletion/"');
    expect(read("src/app/account-deletion/page.tsx")).toContain("<AccountDeletionGuide />");
    expect(read("src/components/AccountDeletionGuide.tsx")).toContain("<AccountDeletionForm />");
  });

  it("matches the request topic the server looks for", () => {
    expect(read("supabase/member_withdrawal.sql")).toContain(`i.topic = '${DELETION_TOPIC}'`);
  });
});
