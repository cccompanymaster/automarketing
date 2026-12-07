// Daily writing routine: turn checked post files into SQL that stores them in
// public.content_posts (run the output with the Supabase SQL tool), then delete
// the files — scheduled manuscripts must not be committed to the public repo.
//
//   npx tsx scripts/posts-to-sql.ts content/blog/a.md content/column/b.md

import fs from "node:fs";
import path from "node:path";
import matter from "gray-matter";

const files = process.argv.slice(2);
if (files.length === 0) {
  console.error("usage: tsx scripts/posts-to-sql.ts <content/blog|column/slug.md>…");
  process.exit(1);
}

// Dollar-quoted literal with a tag that cannot occur in the text.
const lit = (s: string) => {
  let tag = "p";
  while (s.includes("$" + tag + "$")) tag += "x";
  const q = "$" + tag + "$";
  return q + s + q;
};

const values = files.map((f) => {
  const collection = path.basename(path.dirname(f));
  if (collection !== "blog" && collection !== "column") throw new Error(`${f}: not under content/blog or content/column`);
  const { data, content } = matter(fs.readFileSync(f, "utf8"));
  const meta: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(data)) meta[k] = v instanceof Date ? v.toISOString().slice(0, 10) : v;
  const slug = String(meta.slug ?? path.basename(f, ".md"));
  const date = String(meta.datePublished);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error(`${f}: datePublished missing`);
  return `(${lit(collection)}, ${lit(slug)}, ${lit(date)}::date, ${lit(JSON.stringify(meta))}::jsonb, ${lit(content.trim())})`;
});

console.log(`insert into public.content_posts (collection, slug, publish_date, meta, body) values
${values.join(",\n")}
on conflict (collection, slug) do update
  set publish_date = excluded.publish_date, meta = excluded.meta, body = excluded.body, updated_at = now();`);
