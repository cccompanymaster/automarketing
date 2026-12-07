// Admin dashboard. The page itself is static; everything sensitive comes from
// admin-only RPCs at runtime. Only public facts are gathered here at build
// time (published posts, backlog topics, site paths); manuscripts that are
// not public yet are read from the database by admins only.

import { AdminApp } from "@/components/admin/AdminApp";
import type { ContentSummary } from "@/components/admin/AdminContent";
import { BLOG, COLUMN, getPublishedPosts, todayKst } from "@/lib/blog";
import { waitingTopics } from "@/lib/backlog";
import { staticSitePaths } from "@/lib/postPaths";

function contentSummary(): ContentSummary {
  const cols = [
    { key: "blog" as const, c: BLOG },
    { key: "column" as const, c: COLUMN },
  ];
  const published = cols.map(({ key, c }) => ({ key, c, posts: getPublishedPosts(c) }));
  const posts = published
    .flatMap(({ c, posts }) => posts.map((p) => ({ title: p.title, path: `${c.path}${p.slug}/`, date: p.datePublished, collection: c.name })))
    .sort((a, b) => b.date.localeCompare(a.date));
  const waitingRows = waitingTopics();
  return {
    asOf: todayKst(),
    collections: published.map(({ key, c, posts }) => ({ key, name: c.name, path: c.path, published: posts.length })),
    posts,
    waitingRows,
    waiting: {
      blog: waitingRows.filter((r) => r.state === "backlog" && r.collection === "블로그").length,
      column: waitingRows.filter((r) => r.state === "backlog" && r.collection === "칼럼").length,
      hold: waitingRows.filter((r) => r.state === "hold").length,
    },
    staticPaths: staticSitePaths(),
    repoPosts: published.flatMap(({ key, c, posts }) =>
      posts.map((p) => ({ path: `${c.path}${p.slug}/`, date: p.datePublished, slug: p.slug, collection: key })),
    ),
  };
}

export default function AdminPage() {
  return <AdminApp content={contentSummary()} />;
}
