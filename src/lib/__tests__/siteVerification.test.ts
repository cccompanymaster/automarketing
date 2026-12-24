import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { SITE_VERIFICATION } from "@/lib/trackingIds";

describe("Bing ownership file", () => {
  it("bingFile flag matches public/BingSiteAuth.xml", () => {
    expect(fs.existsSync("public/BingSiteAuth.xml")).toBe(SITE_VERIFICATION.bingFile);
  });
});
