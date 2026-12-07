// Content backlog (content/backlog.md) — the queue of questions to answer.
// Build-time only (reads the file). The admin 콘텐츠 tab shows the waiting
// topics; the daily writing routine picks column topics from the top.

import fs from "node:fs";
import path from "node:path";

export const BACKLOG_FILE = path.join(process.cwd(), "content", "backlog.md");

export type BacklogState = "backlog" | "hold" | "scheduled" | "published" | "other";

export interface BacklogRow {
  question: string;
  /** 근거 column (where the question came from / product link / season note). */
  basis: string;
  type: string;
  state: BacklogState;
  /** Publish date for `scheduled YYYY-MM-DD` rows. */
  date: string | null;
  /** Post URL, or the note for hold rows. */
  url: string;
  collection: "블로그" | "칼럼";
}

/** Parse the backlog table. Rows keep file order (= priority). */
export function parseBacklog(md: string): BacklogRow[] {
  const rows: BacklogRow[] = [];
  for (const line of md.split("\n")) {
    if (!line.startsWith("|") || /^\|\s*-/.test(line)) continue;
    const cells = line.slice(1, line.endsWith("|") ? -1 : undefined).split("|").map((c) => c.trim());
    if (cells.length < 4 || cells[0] === "질문") continue;
    const [question, basis, type, status, url = ""] = cells;
    const m = /^scheduled\s+(\d{4}-\d{2}-\d{2})$/.exec(status);
    const state: BacklogState = m ? "scheduled" : status === "backlog" || status === "hold" || status === "published" ? status : "other";
    const isColumn = url.startsWith("/column/") || (!url.startsWith("/blog/") && basis.startsWith("칼럼"));
    rows.push({ question, basis, type, state, date: m ? m[1] : null, url, collection: isColumn ? "칼럼" : "블로그" });
  }
  return rows;
}

export function readBacklog(file = BACKLOG_FILE): BacklogRow[] {
  return fs.existsSync(file) ? parseBacklog(fs.readFileSync(file, "utf8")) : [];
}

/** Topics not yet written: waiting (backlog) and on hold. */
export function waitingTopics(rows: BacklogRow[] = readBacklog()): BacklogRow[] {
  return rows.filter((r) => r.state === "backlog" || r.state === "hold");
}
