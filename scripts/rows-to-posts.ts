// Daily routine: once database posts are public, move them into the
// repository (single source again). Input is the JSON array returned by
//   select json_agg(json_build_object('collection', collection, 'slug', slug, 'meta', meta, 'body', body))
//   from public.content_posts where publish_date <= (now() at time zone 'Asia/Seoul')::date;
// saved to a file. Writes content/<blog|column>/<slug>.md (same format the
// deploy sync writes); afterwards delete those rows from the database.
//
//   npx tsx scripts/rows-to-posts.ts /path/to/rows.json

import fs from "node:fs";
import path from "node:path";
import matter from "gray-matter";
import type { DbPostRow } from "../src/lib/contentPosts";

const file = process.argv[2];
if (!file) {
  console.error("usage: tsx scripts/rows-to-posts.ts <rows.json>");
  process.exit(1);
}
const rows = (JSON.parse(fs.readFileSync(file, "utf8")) ?? []) as DbPostRow[];
for (const r of rows) {
  if (r.collection !== "blog" && r.collection !== "column") throw new Error(`bad collection: ${r.collection}`);
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(r.slug)) throw new Error(`bad slug: ${r.slug}`);
  const target = path.join("content", r.collection, `${r.slug}.md`);
  fs.writeFileSync(target, matter.stringify(`\n${r.body.trim()}\n`, { ...r.meta, slug: r.slug, status: "published" }));
  console.log(`wrote ${target}`);
}
