import { describe, expect, it } from "vitest";
import { INSTALL_URL, inviteContent, normalizeInvite } from "../arkInstall";

describe("App invitations", () => {
  it("keeps the code out of query strings and uses the same host", () => {
    const content = inviteContent(" 12345abcde ");
    expect(content.url).toBe(INSTALL_URL + "#r=12345ABCDE");
    expect(content.signup).toBe("/start/?signup=1#r=12345ABCDE");
    expect(content.message.split(INSTALL_URL)).toHaveLength(2);
  });
  it("shares a plain install link without a valid code", () => {
    for (const input of ["", "123", "ABCDEF1234&x=y", "//evil.org", null]) {
      expect(normalizeInvite(input)).toBe("");
      expect(inviteContent(input ?? undefined).message).not.toContain("1,000P");
      expect(inviteContent(input ?? undefined).url).toBe(INSTALL_URL);
    }
  });
});
