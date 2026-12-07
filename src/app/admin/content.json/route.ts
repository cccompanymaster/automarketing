// Admin 콘텐츠 tab data: waiting backlog topics and the full text of posts
// that are not public yet (scheduled / draft / review), so the owner can read
// manuscripts before their publish date. Emitted as a static file at build
// time and fetched only when the tab opens (keeps the /admin page light).
// /admin is disallowed in robots.txt; these posts go public within days anyway.

import { BLOG, COLUMN, readAllPosts, todayKst } from "@/lib/blog";
import { waitingTopics } from "@/lib/backlog";
import type { AdminContentDetail } from "@/components/admin/AdminContent";

export const dynamic = "force-static";

export function GET() {
  const today = todayKst();
  const manuscripts = [BLOG, COLUMN]
    .flatMap((c) =>
      readAllPosts(c.dir)
        .filter((p) => p.status !== "merged")
        .filter((p) => p.datePublished > today || p.status === "draft" || p.status === "review")
        .map((p) => ({
          collection: c.name,
          path: `${c.path}${p.slug}/`,
          file: `content/${c === BLOG ? "blog" : "column"}/${p.slug}.md`,
          status: p.status,
          title: p.title,
          question: p.question,
          answer: p.answer,
          description: p.description,
          datePublished: p.datePublished,
          data_asof: p.data_asof,
          reviewedBy: p.reviewedBy,
          html: p.html,
          faq: p.faq,
          sources: p.sources,
        })),
    )
    .sort((a, b) => a.datePublished.localeCompare(b.datePublished));
  const body: AdminContentDetail = { asOf: today, waiting: waitingTopics(), manuscripts };
  return Response.json(body);
}
