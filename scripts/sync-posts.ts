// Deploy step: pull posts whose publish date has come from the database
// (public_due_posts, anon key) and write them as content/<blog|column>/<slug>.md
// before the tests and build. Scheduled manuscripts never enter the public
// repository. A database post that would fail the publish gate is skipped
// with a warning instead of breaking the deploy (src/lib/syncPosts.ts).
// Without Supabase env vars this does nothing; if the database can't be
// reached the deploy fails, so the live site keeps yesterday's posts.
//
//   NEXT_PUBLIC_SUPABASE_URL=… NEXT_PUBLIC_SUPABASE_ANON_KEY=… npx tsx scripts/sync-posts.ts

import fs from "node:fs";
import path from "node:path";
import matter from "gray-matter";
import { createClient } from "@supabase/supabase-js";
import { BLOG, COLUMN, readAllPosts } from "../src/lib/blog";
import type { ContentCollection, DbPostRow } from "../src/lib/contentPosts";
import { planSync } from "../src/lib/syncPosts";

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const warn = (msg: string) => console.log(process.env.GITHUB_ACTIONS ? `::warning::${msg}` : `warning: ${msg}`);

async function main() {
  if (!URL || !KEY) {
    console.log("sync-posts: Supabase env not set — skipping");
    return;
  }
  const supabase = createClient(URL, KEY, { auth: { persistSession: false } });
  const { data, error } = await supabase.rpc("public_due_posts");
  if (error) throw new Error(`public_due_posts: ${error.message}`);
  const rows = (data ?? []) as DbPostRow[];

  const dirs: Record<ContentCollection, string> = { blog: BLOG.dir, column: COLUMN.dir };
  const plan = planSync(rows, { blog: readAllPosts(BLOG.dir), column: readAllPosts(COLUMN.dir) });
  for (const s of plan.skipped) warn(`${s.collection}/${s.slug} skipped: ${s.reason}`);
  for (const { collection, post, row } of plan.write) {
    const meta = { ...row.meta, slug: post.slug, status: "published" };
    fs.writeFileSync(path.join(dirs[collection], `${post.slug}.md`), matter.stringify(`\n${row.body.trim()}\n`, meta));
  }
  console.log(`sync-posts: ${plan.write.length} of ${rows.length} database posts written`);
}

main().catch((e) => {
  console.error(`sync-posts failed: ${e instanceof Error ? e.message : String(e)}`);
  process.exit(1);
});
