import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { appReturnUrl } from "@/lib/appLogin";
import { CONSENT_DOC_VERSION } from "@/lib/consents";
import { DELETION_TOPIC } from "@/lib/inquiry";
import { orderFormFor } from "@/lib/orderForms";
import { PRICING } from "@/lib/pricing";

const read = (p: string) => readFileSync(new URL(`../../../android/app/src/main/${p}`, import.meta.url), "utf8");
const kotlin = (f: string) => read(`java/kr/ai/selfmarketing/ark/${f}`);

describe("Android app stays in step with the website", () => {
  it("records consent under the current document version (run: npx tsx android/scripts/catalog.cts)", () => {
    expect(JSON.parse(read("assets/legal.json")).version).toBe(CONSENT_DOC_VERSION);
  });

  it("only lists products the website still sells, and none that need a password or break store rules", () => {
    const items = PRICING.flatMap((g) => g.items);
    const catalog: { name: string }[] = JSON.parse(read("assets/catalog.json"));
    expect(catalog.length).toBeGreaterThan(9);
    for (const { name } of catalog) {
      expect(items.find((i) => i.name === name)?.amountKrw, name).toBeTruthy();
      expect(orderFormFor(name)?.fields.some((f) => f.type === "secret") ?? false, name).toBe(false);
      expect(name).not.toMatch(/리워드|트래픽|가구매|리뷰|후기|좋아요|팔로워|구독자|조회수|보장|이웃/);
    }
  });

  it("shares the login return link and the deletion topic", () => {
    expect(read("AndroidManifest.xml")).toContain('android:scheme="marketingark" android:host="login"');
    expect(kotlin("Shop.kt")).toContain(`"${DELETION_TOPIC}"`);
  });
});

describe("app login return", () => {
  it("builds the app link only from a well-formed code", () => {
    expect(appReturnUrl("?code=1f2e3d4c-0000-4000-8000-123456789abc")).toBe(
      "intent://login?code=1f2e3d4c-0000-4000-8000-123456789abc#Intent;scheme=marketingark;package=kr.ai.selfmarketing.ark;end",
    );
    for (const bad of ["", "?code=", "?code=short", "?error=access_denied", "?code=abcdefgh%3Bpackage%3Devil", "?code=abcdefgh%23Intent"])
      expect(appReturnUrl(bad)).toBeNull();
  });
});
