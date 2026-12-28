import { afterEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { ExperienceConsent } from "@/components/ExperienceConsent";

vi.mock("next/navigation", () => ({ usePathname: () => "/privacy/" }));
vi.mock("@/lib/trackingIds", () => ({ CLARITY_ID: "test-project" }));
// Render the hydrated external-store snapshot without a browser/real analytics.
vi.mock("react", async (original) => ({
  ...await original<typeof import("react")>(),
  useSyncExternalStore: (_: unknown, read: () => unknown) => read(),
}));
afterEach(() => vi.unstubAllGlobals());

function settings(choice: string | null, dnt = "0") {
  vi.stubGlobal("location", { hostname: "selfmarketing.ai.kr" });
  vi.stubGlobal("navigator", { doNotTrack: dnt });
  vi.stubGlobal("localStorage", { getItem: () => choice });
  return renderToStaticMarkup(createElement(ExperienceConsent));
}

const source = readFileSync("public/experience.js", "utf8");
const key = "cc_clarity_v1";
function fixture(choice: string | null, path = "/pricing/", search = "") {
  const store = new Map(choice === null ? [] : [[key, choice]]);
  const scripts: string[] = [];
  const commands: unknown[][] = [];
  const events = new EventTarget();
  const location = { hostname: "selfmarketing.ai.kr", origin: "https://selfmarketing.ai.kr", pathname: path, search, hash: "" };
  const window = Object.assign(events, { top: null as unknown, clarity: (...args: unknown[]) => commands.push(args) });
  window.top = window;
  const body = { matches: () => false, querySelectorAll: () => [], setAttribute: () => {} };
  const document = {
    currentScript: { src: "https://selfmarketing.ai.kr/experience.js?project=test-project" },
    body, querySelector: () => body, createElement: () => ({}),
    head: { appendChild: (tag: { src: string }) => scripts.push(tag.src) },
    addEventListener: () => {},
  };
  const context = {
    window, location, document, navigator: {}, URL,
    localStorage: { getItem: (k: string) => store.get(k) ?? null },
    MutationObserver: class { observe() {} },
  };
  const run = () => runInNewContext(source, context);
  return { store, scripts, commands, events, location, run };
}
const state = (grant: boolean) => ["consentv2", { ad_Storage: "denied", analytics_Storage: grant ? "granted" : "denied" }];

describe("optional screen analysis", () => {
  it.each([null, "", "invalid"])("never treats an unspecified choice as consent (%s)", value => {
    const markup = settings(value);
    expect(markup).toContain("아직 선택하지 않았어요");
    expect(markup.match(/aria-pressed="false"/g)).toHaveLength(2);
    const f = fixture(value); f.run(); expect(f.scripts).toEqual([]);
  });
  it("reflects a saved choice and respects DNT even after a grant", () => {
    expect(settings("yes")).toContain("켜기 ✓");
    expect(settings("no")).toContain("끄기 ✓");
    expect(settings("yes", "1")).toBe("");
    const f = fixture("no"); f.run(); expect(f.scripts).toEqual([]);
  });
  it("gates the vendor on an eligible page; revokes and restores across navigation and tabs", () => {
    const f = fixture("yes", "/privacy/");
    f.run(); expect(f.scripts).toEqual([]);
    f.location.pathname = "/pricing/"; f.location.search = "?email=fixture";
    f.run(); expect(f.scripts).toEqual([]);
    f.location.search = ""; f.run();
    expect(f.scripts).toEqual(["https://www.clarity.ms/tag/test-project"]);
    expect(f.commands).toEqual([state(true)]);
    f.location.pathname = "/privacy/"; f.events.dispatchEvent(new Event("cc-route"));
    expect(f.commands.at(-1)).toEqual(["stop"]);
    f.store.set(key, "no"); f.events.dispatchEvent(new Event("cc-choice"));
    expect(f.commands.slice(-2)).toEqual([state(false), ["stop"]]);
    f.location.pathname = "/pricing/"; f.events.dispatchEvent(new Event("cc-route"));
    expect(f.commands.at(-1)).toEqual(["stop"]);
    f.store.set(key, "yes");
    f.events.dispatchEvent(Object.assign(new Event("storage"), { key }));
    expect(f.commands.slice(-2)).toEqual([state(true), ["start"]]);
    f.store.delete(key);
    f.events.dispatchEvent(Object.assign(new Event("storage"), { key: null }));
    expect(f.commands.slice(-2)).toEqual([state(false), ["stop"]]);
    expect(f.scripts).toHaveLength(1);
  });
});
