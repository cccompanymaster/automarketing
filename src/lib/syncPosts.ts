// Which database posts the deploy writes into content/ (scripts/sync-posts.ts).
// Pure: given the due rows and the repository posts, returns the posts that
// pass the publish gate and the reasons the others were skipped. A repo file
// with the same slug wins; a dropped post can break another's link, so
// validation repeats until nothing more is dropped.

import { validatePost, type Post } from "@/lib/postGate";
import { knownPathsOn } from "@/lib/postPaths";
import { COLLECTION_PATH, dbRowToPost, type ContentCollection, type DbPostRow } from "@/lib/contentPosts";

export interface SyncPlan {
  write: { collection: ContentCollection; post: Post; row: DbPostRow }[];
  skipped: { collection: ContentCollection; slug: string; reason: string }[];
}

export function planSync(rows: DbPostRow[], repo: Record<ContentCollection, Post[]>): SyncPlan {
  const skipped: SyncPlan["skipped"] = [];
  const repoSlugs = new Set([...repo.blog, ...repo.column].map((p) => p.slug));
  let candidates = rows
    .filter((r) => {
      if (!repoSlugs.has(r.slug)) return true;
      skipped.push({ collection: r.collection, slug: r.slug, reason: "same slug exists in the repository — keeping the file" });
      return false;
    })
    .map((row) => ({ collection: row.collection, post: dbRowToPost(row), row }));

  for (;;) {
    const all = [
      ...(["blog", "column"] as const).flatMap((c) => repo[c].map((p) => ({ c, p }))),
      ...candidates.map((x) => ({ c: x.collection, p: x.post })),
    ];
    const dated = all.map(({ c, p }) => ({ path: `${COLLECTION_PATH[c]}${p.slug}/`, date: p.datePublished }));
    const seen = new Map<string, number>();
    for (const { p } of all) for (const k of [p.title, p.description, p.question]) seen.set(k, (seen.get(k) ?? 0) + 1);
    const failed = candidates.filter(({ collection, post }) => {
      const problems = validatePost(post, {
        knownPaths: knownPathsOn(post.datePublished, dated),
        allSlugs: new Set(all.filter((x) => x.c === collection).map((x) => x.p.slug)),
        hubPath: COLLECTION_PATH[collection],
      });
      if ([post.title, post.description, post.question].some((k) => (seen.get(k) ?? 0) > 1)) problems.push("제목·설명·질문 중복");
      if (problems.length) skipped.push({ collection, slug: post.slug, reason: problems.join(", ") });
      return problems.length > 0;
    });
    if (failed.length === 0) break;
    candidates = candidates.filter((x) => !failed.includes(x));
  }
  return { write: candidates, skipped };
}
