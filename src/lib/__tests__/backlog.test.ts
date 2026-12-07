import { describe, expect, it } from "vitest";
import { parseBacklog, readBacklog, waitingTopics } from "@/lib/backlog";

describe("backlog", () => {
  it("parses states, dates and collections", () => {
    const rows = parseBacklog(
      [
        "| 질문 | 근거 | 유형 | 상태 | URL |",
        "|---|---|---|---|---|",
        "| 주휴수당 조건 | 추정 | question | published | /blog/weekly-holiday-pay-2026/ |",
        "| 신메뉴 홍보 방법 | 칼럼 (운영 가이드) | question | scheduled 2026-12-07 | /column/new-menu-launch/ |",
        "| 설날 연휴 마케팅 준비 | 칼럼 (시즌: 2027-01 중순 전 발행) | question | backlog | |",
        "| 업종별 마케팅 | 키워드 리스트 B | question | hold | 실데이터 확보 후 |",
      ].join("\n"),
    );
    expect(rows.map((r) => r.state)).toEqual(["published", "scheduled", "backlog", "hold"]);
    expect(rows[1]).toMatchObject({ date: "2026-12-07", collection: "칼럼" });
    expect(rows[0].collection).toBe("블로그");
    expect(rows[2].collection).toBe("칼럼");
    expect(waitingTopics(rows).map((r) => r.question)).toEqual(["설날 연휴 마케팅 준비", "업종별 마케팅"]);
  });

  it("reads the real backlog without unknown states", () => {
    const rows = readBacklog();
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.filter((r) => r.state === "other").map((r) => r.question)).toEqual([]);
  });
});
