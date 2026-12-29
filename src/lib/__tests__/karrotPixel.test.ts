import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const site = "https://selfmarketing.ai.kr";
const mock = vi.hoisted(() => ({ client: vi.fn() }));
vi.mock("@/lib/supabase", () => ({ getSupabase: mock.client }));
vi.mock("@/lib/trackingIds", () => ({
  KARROT_PIXEL_ID: "9007199254740993123", KAKAO_PIXEL_ID: "", META_PIXEL_ID: "", NAVER_ANALYTICS_ID: "",
}));

function setupBrowser() {
  const location = new URL(site + "/");
  const storage = new Map<string, string>();
  const pixel = { init: vi.fn(), track: vi.fn() };
  const scripts: HTMLScriptElement[] = [];
  const win = { location, dispatchEvent: vi.fn(), karrotPixel: undefined as typeof pixel | undefined };
  const doc = {
    referrer: "", createElement: () => ({}),
    head: { appendChild: (script: HTMLScriptElement) => scripts.push(script) },
  };
  vi.stubGlobal("window", win);
  vi.stubGlobal("document", doc);
  vi.stubGlobal("navigator", {});
  vi.stubGlobal("localStorage", { getItem: () => storage.get("choice") ?? null });
  vi.stubGlobal("sessionStorage", {
    getItem: (k: string) => storage.get(k), setItem: (k: string, v: string) => storage.set(k, v),
    removeItem: (k: string) => storage.delete(k),
  });
  return { location, doc, pixel, scripts, storage, win, finish() {
    win.karrotPixel = pixel;
    scripts[0].onload?.(new Event("load"));
  } };
}

const consent = { terms: true, privacy: true, marketing: false, thirdParty: false };
function setupDatabase() {
  let n = 0;
  const first = vi.fn(async () => ({ data: [{ id: "row1" }], error: null }));
  const read = { eq: () => read, order: () => read, limit: first };
  const insert = vi.fn(() => ({
    error: null, select: async () => ({ data: [{ id: "row" + (++n) }], error: null as null | { message: string } }),
  }));
  mock.client.mockReturnValue({ from: () => ({ insert, select: () => read }) });
  return { insert, first };
}

describe("Karrot signup measurement", () => {
  beforeEach(() => { vi.resetModules(); mock.client.mockReset(); });
  afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

  it("holds a signup until order parameters are gone, and never sends them", async () => {
    const b = setupBrowser();
    b.storage.set("choice", "yes");
    const { syncKarrot, confirmedKarrotSignup } = await import("@/lib/karrotPixel");
    b.location.href = site + "/start/?service=blog&buy=example";
    confirmedKarrotSignup();
    b.location.href = site + "/store/blog-write/?buy=example";
    syncKarrot();
    expect(b.scripts).toHaveLength(0);
    b.location.href = site + "/store/blog-write/";
    syncKarrot();
    b.finish();
    syncKarrot();
    expect(b.pixel.track.mock.calls).toEqual([["ViewPage"], ["CompleteRegistration"]]);
  });

  it("never loads or replays a registration without a prior advertising choice", async () => {
    const b = setupBrowser();
    const { first } = setupDatabase();
    const { syncKarrot } = await import("@/lib/karrotPixel");
    const { recordConsents } = await import("@/lib/consents");
    syncKarrot();
    b.storage.set("choice", "no");
    await recordConsents(consent, "signup", "member");
    syncKarrot();
    expect(first).not.toHaveBeenCalled();
    expect(b.scripts).toHaveLength(0);
    b.storage.set("choice", "yes");
    syncKarrot();
    b.finish();
    expect(b.pixel.track.mock.calls).toEqual([["ViewPage"]]);
  });

  it("counts only the first committed signup, even during concurrent writes and a slow SDK", async () => {
    const b = setupBrowser();
    setupDatabase();
    b.storage.set("choice", "yes");
    const { syncKarrot } = await import("@/lib/karrotPixel");
    const { recordConsents } = await import("@/lib/consents");
    syncKarrot();
    await Promise.all([recordConsents(consent, "signup", "member"), recordConsents(consent, "signup", "member")]);
    expect(b.scripts).toHaveLength(1);
    expect(b.scripts[0].src).toBe("https://karrot-pixel.business.daangn.com/karrot-pixel.js");
    b.finish();
    syncKarrot();
    await recordConsents(consent, "signup", "member");
    await recordConsents(consent, "mypage", "member");
    expect(b.pixel.init.mock.calls).toEqual([["9007199254740993123"]]);
    expect(b.pixel.track.mock.calls).toEqual([["ViewPage"], ["CompleteRegistration"]]);
  });

  it("does not count a form click, OAuth intent, login, lead, order, failed save or demo", async () => {
    const b = setupBrowser();
    const { insert } = setupDatabase();
    b.storage.set("choice", "yes");
    const { syncKarrot } = await import("@/lib/karrotPixel");
    const { sendConversion } = await import("@/lib/adPixels");
    const { recordConsents } = await import("@/lib/consents");
    syncKarrot();
    b.finish();
    for (const event of ["signup_complete", "login_success", "generate_lead", "purchase"]) sendConversion(event);
    insert.mockReturnValueOnce({ error: null, select: async () => ({ data: [], error: { message: "failed" } }) });
    await expect(recordConsents(consent, "signup", "member")).rejects.toThrow("failed");
    mock.client.mockReturnValue(null);
    await recordConsents(consent, "signup", "demo");
    expect(b.pixel.track.mock.calls).toEqual([["ViewPage"]]);
  });

  it("holds a verified registration on the OAuth callback and skips private views", async () => {
    const b = setupBrowser();
    b.storage.set("choice", "yes");
    const { syncKarrot, confirmedKarrotSignup } = await import("@/lib/karrotPixel");
    b.location.href = site + "/auth/callback/?code=example";
    confirmedKarrotSignup();
    b.location.href = site + "/mypage/#access_token=example";
    syncKarrot();
    expect(b.scripts).toHaveLength(0);
    b.location.href = site + "/mypage/";
    syncKarrot();
    b.finish();
    syncKarrot();
    expect(b.pixel.track.mock.calls).toEqual([["CompleteRegistration"]]);
    b.location.href = site + "/pricing/";
    syncKarrot();
    syncKarrot();
    expect(b.pixel.track.mock.calls).toEqual([["CompleteRegistration"], ["ViewPage"]]);
  });

  it("checks consent again after loading and honors privacy signals and sensitive referrers", async () => {
    const b = setupBrowser();
    b.storage.set("choice", "yes");
    const { syncKarrot, confirmedKarrotSignup } = await import("@/lib/karrotPixel");
    vi.stubGlobal("navigator", { globalPrivacyControl: true });
    syncKarrot();
    vi.stubGlobal("navigator", { doNotTrack: "1" });
    syncKarrot();
    vi.stubGlobal("navigator", {});
    b.doc.referrer = site + "/auth/callback/?code=example";
    syncKarrot();
    b.doc.referrer = "";
    b.location.href = site + "/start/?email=example";
    syncKarrot();
    expect(b.scripts).toHaveLength(0);
    b.location.href = site + "/?kmckid=example";
    confirmedKarrotSignup();
    b.storage.set("choice", "no");
    b.finish();
    expect(b.pixel.init).not.toHaveBeenCalled();
    expect(b.pixel.track).not.toHaveBeenCalled();
  });
});
