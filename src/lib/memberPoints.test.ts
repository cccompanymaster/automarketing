import { beforeEach, expect, it, vi } from "vitest";
import { findPointMembers, grantPoints, pointPreview, pointProblem } from "./memberPoints";

const rpc = vi.hoisted(() => vi.fn());
vi.mock("@/lib/supabase", () => ({ getSupabase: () => ({ rpc }) }));
beforeEach(() => rpc.mockReset());

const member = { id: "member", email: "test@example.test", name: null, phone: null };
const input = { user: member.id, email: member.email, amount: 1000, reason: " 가입 축하 ", latest: null, request: "same-request" };

it("accepts only whole points in the existing bonus range and a public reason", () => {
  for (const s of ["", "0", "+4", "-5", "1e3", "2.5", "01", "1000001", "1,000", "500원"]) {
    expect(pointProblem(s, "감사")).toBeTruthy();
  }
  for (const s of ["1", "1000", "1000000"]) expect(pointProblem(s, "가입 축하")).toBeNull();
  for (const reason of ["   ", "x".repeat(81), "a\nb"]) expect(pointProblem("1", reason)).toBeTruthy();
});

it("never contacts the wallet on invalid input", async () => {
  await expect(grantPoints({ ...input, amount: 0 })).rejects.toThrow();
  expect(rpc).not.toHaveBeenCalled();
});

it("looks up members outside the dashboard page and checks the account before review", async () => {
  rpc.mockResolvedValueOnce({ data: [member] }).mockResolvedValueOnce({ data: { email: "changed@example.test" } });
  expect(await findPointMembers("  test  ")).toEqual([member]);
  expect(rpc).toHaveBeenCalledWith("admin_point_members", { p_query: "test" });
  await expect(pointPreview(member)).rejects.toThrow("정보가 바뀌었어요");
});

it("keeps the same request ID after a lost response and uses the server balance", async () => {
  const receipt = { id: "tx", balance: 1234, amount: 1000, memo: "가입 축하" };
  rpc.mockResolvedValueOnce({ error: { message: "network" } }).mockResolvedValueOnce({ data: receipt });
  await expect(grantPoints(input)).rejects.toThrow("지급 결과");
  expect(await grantPoints(input)).toEqual(receipt);
  expect(rpc.mock.calls[0]).toEqual(rpc.mock.calls[1]);
  expect(rpc).toHaveBeenCalledWith("admin_grant_member_points", {
    p_user: member.id, p_email: member.email, p_request: input.request, p_reason: "가입 축하", p_amount: 1000, p_latest: null,
  });
});

it("does not assume success when another transaction changed the wallet", async () => {
  rpc.mockResolvedValueOnce({ error: { message: "wallet_changed" } });
  await expect(grantPoints(input)).rejects.toThrow("캐시 내역이 바뀌었어요");
});
