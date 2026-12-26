import { afterEach, expect, it, vi } from "vitest";

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("../supabase", () => ({ getSupabase: () => ({ rpc }) }));
async function load(enabled: boolean) {
  vi.stubEnv("NEXT_PUBLIC_ARK_REFERRALS", String(enabled));
  return import("../referrals");
}
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
  rpc.mockReset();
});

it("hides rewards without an active deployment, without contacting missing RPCs", async () => {
  const feature = await load(false);
  expect(await feature.referralAvailable()).toBe(false);
  expect(await feature.myInvite()).toBeNull();
  expect(rpc).not.toHaveBeenCalled();
});

it("requires server approval for a well-formed code, with no local award", async () => {
  const feature = await load(true);
  expect(await feature.referralAvailable("bad")).toBe(false);
  expect(rpc).not.toHaveBeenCalled();
  rpc.mockResolvedValueOnce({ data: true }).mockRejectedValueOnce(new Error("offline"));
  expect(await feature.referralAvailable("abcde12345")).toBe(true);
  expect(rpc).toHaveBeenCalledWith("referral_available", { p_code: "ABCDE12345" });
  expect(await feature.referralAvailable("abcde12345")).toBe(false);
});

it("only displays a verified personal code and count", async () => {
  const feature = await load(true);
  rpc.mockResolvedValueOnce({data: {code:"000A0B0123",joins:3}}).mockResolvedValueOnce({ data: null });
  expect(await feature.myInvite()).toEqual({code:"000A0B0123",joins:3});
  expect(await feature.myInvite()).toBeNull();
});

it("clears and expires a social invitation in its own browser tab", async () => {
  const feature = await load(true);
  const values = new Map();
  vi.stubGlobal("sessionStorage", {
    getItem: (k:string) => values.get(k), setItem: (k:string,v:string) => values.set(k,v), removeItem: (k:string) => values.delete(k),
  });
  const now = vi.spyOn(Date,"now").mockReturnValue(100000);
  feature.rememberSocialInvite("0123456789");
  expect(feature.socialInvite()).toBe("0123456789");
  now.mockReturnValue(2000000);
  expect(feature.socialInvite()).toBe("");
  feature.rememberSocialInvite("0123456789");
  feature.rememberSocialInvite();
  expect(feature.socialInvite()).toBe("");
  now.mockRestore();
});
