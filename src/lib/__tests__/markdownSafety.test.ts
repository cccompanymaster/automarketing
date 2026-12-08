import { describe, expect, it } from "vitest";
import { renderMarkdown, safeHref } from "@/lib/postGate";

describe("renderMarkdown safety", () => {
  it("shows raw HTML as text", () => {
    const html = renderMarkdown('안녕 <script>alert(1)</script>\n\n<img src=x onerror="alert(1)">');
    expect(html).not.toMatch(/<script|<img src=x/i);
    expect(html).toContain("&lt;script&gt;");
  });

  it("drops javascript: and data: links but keeps normal ones", () => {
    const html = renderMarkdown("[a](javascript:alert(1)) [b](data:text/html,x) [c](/blog/) [d](https://www.law.go.kr/)");
    expect(html).not.toMatch(/javascript:|data:text/);
    expect(html).toContain('<a href="/blog/">c</a>');
    expect(html).toContain('<a href="https://www.law.go.kr/">d</a>');
  });

  it("keeps tables and the ~ range escape working", () => {
    const html = renderMarkdown("| 항목 | 금액 |\n|---|---|\n| 수수료 | 2,400~3,400원 |");
    expect(html).toContain("<table>");
    expect(html).toContain("2,400~3,400원");
    expect(html).not.toContain("<del>");
  });

  it("classifies hrefs", () => {
    expect(safeHref("/pricing/")).toBe("/pricing/");
    expect(safeHref("//evil.example")).toBeNull();
    expect(safeHref(" JavaScript:alert(1)")).toBeNull();
    expect(safeHref("mailto:a@b.c")).toBe("mailto:a@b.c");
  });
});
