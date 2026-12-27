import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const auth = { getUser: vi.fn(), updateUser: vi.fn() };
vi.mock("@/lib/supabase", () => ({ getSupabase: () => ({ auth }), isSupabaseConfigured: true }));
import { saveSignupSource } from "@/lib/consents";

const signedIn = (u: object) => auth.getUser.mockResolvedValue({ data: { user: { created_at: new Date().toISOString(), user_metadata: {}, ...u } } });

beforeEach(() => {
  const first = { s: "noahgroup.co.kr", m: "referral", lp: "/", t: new Date(2026, 11, 26).getTime() };
  vi.stubGlobal("window", { location: { pathname: "/auth/callback/" } });
  vi.stubGlobal("localStorage", { getItem: () => JSON.stringify({ first }) });
  auth.updateUser.mockReset().mockResolvedValue({ error: null });
});
afterEach(() => vi.unstubAllGlobals());

describe("saveSignupSource", () => {
  it("stores where a new social member first came from", async () => {
    signedIn({});
    await saveSignupSource("카카오 가입");
    expect(auth.updateUser).toHaveBeenCalledWith({ data: { source: "처음: noahgroup.co.kr / referral → / (12/26) | 신청: 카카오 가입" } });
  });
  it("keeps a source that is already there and skips older accounts", async () => {
    signedIn({ user_metadata: { source: "처음: naver / cpc" } });
    await saveSignupSource("이메일 가입");
    signedIn({ created_at: "2026-01-01T00:00:00Z" });
    await saveSignupSource("카카오 가입");
    expect(auth.updateUser).not.toHaveBeenCalled();
  });
  it("never throws, so a signup is not blocked", async () => {
    auth.getUser.mockRejectedValue(new Error("offline"));
    await expect(saveSignupSource("카카오 가입")).resolves.toBeUndefined();
  });
});
