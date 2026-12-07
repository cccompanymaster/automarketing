// Posts kept in the database until their publish date (public.content_posts).
// The repository is public, so scheduled manuscripts live here instead of in
// content/: only admins can read or edit them (admin RPCs), and the deploy
// build pulls the posts whose date has come (scripts/sync-posts.ts →
// public_due_posts) and writes them as content/<blog|column>/<slug>.md.

import { getSupabase } from "@/lib/supabase";
import { metaFromData, renderMarkdown, type Post, type PostFaq } from "@/lib/postGate";

export type ContentCollection = "blog" | "column";

export const COLLECTION_NAME: Record<ContentCollection, string> = { blog: "사장님 블로그", column: "마케팅 칼럼" };
export const COLLECTION_PATH: Record<ContentCollection, string> = { blog: "/blog/", column: "/column/" };

export interface DbPostRow {
  collection: ContentCollection;
  slug: string;
  meta: Record<string, unknown>;
  body: string;
  publish_date?: string;
  updated_at?: string;
  updated_by?: string | null;
}

/** Database row → the same Post shape the site renders from files. */
export function dbRowToPost(row: DbPostRow): Post {
  const meta = metaFromData({ ...row.meta, slug: row.slug }, row.slug);
  return { ...meta, status: "published", body: row.body.trim(), html: renderMarkdown(row.body) };
}

/** Fields the admin editor may change (the database function enforces the same list). */
export interface PostPatch {
  title: string;
  question: string;
  answer: string;
  description: string;
  thumb: string;
  emoji: string;
  faq: PostFaq[];
  datePublished: string;
  body: string;
}

export interface AdminPostRow {
  collection: ContentCollection;
  slug: string;
  publishDate: string;
  meta: Record<string, unknown>;
  body: string;
  updatedAt: string;
  updatedBy: string | null;
}

// Demo mode (no Supabase): one sample manuscript so the editor can be tried.
const demoDate = () => new Date(Date.now() + 9 * 3600_000 + 2 * 86_400_000).toISOString().slice(0, 10);
let demoRows: AdminPostRow[] | null = null;
function demo(): AdminPostRow[] {
  if (demoRows) return demoRows;
  const date = demoDate();
  demoRows = [
    {
      collection: "column",
      slug: "demo-manuscript",
      publishDate: date,
      updatedAt: new Date().toISOString(),
      updatedBy: null,
      meta: {
        title: "예시 원고 — 데이터베이스 연결 전 미리보기",
        question: "예시 원고 질문",
        answer: "데이터베이스가 연결되면 매일 예약된 실제 원고가 여기에 보여요.",
        description: "관리자 원고 편집기를 미리 볼 수 있는 예시 원고예요. 실제 사이트에서는 매일 작업이 쓴 블로그·칼럼 예약 원고가 이 목록에 나오고, 제목을 눌러 읽고 고칠 수 있어요.",
        thumb: "예시|원고",
        emoji: "📝",
        theme: "slate",
        type: "question",
        datePublished: date,
        dateModified: date,
        data_asof: date,
        author: "마케팅방주 편집팀",
        reviewedBy: "예시",
        sources: [{ name: "마케팅방주", url: "https://selfmarketing.ai.kr/" }],
        faq: [
          { q: "예시 질문 1", a: "예시 답 1" },
          { q: "예시 질문 2", a: "예시 답 2" },
        ],
        related: [],
        status: "published",
        changelog: [`${date} 발행`],
      },
      body: `## 예시 소제목\n\n${date} 기준 예시 본문이에요. [마케팅 칼럼](/column/), [스토어](/pricing/), [계산기](/tools/)로 이어져요.`,
    },
  ];
  return demoRows;
}

/** Admin manuscript list (sample rows in demo mode). */
export async function adminContentPosts(): Promise<AdminPostRow[] | null> {
  const supabase = getSupabase();
  if (!supabase) return demo();
  const { data, error } = await supabase.rpc("admin_content_posts");
  if (error) throw new Error(error.message);
  return ((data ?? []) as Required<DbPostRow>[]).map((r) => ({
    collection: r.collection,
    slug: r.slug,
    publishDate: r.publish_date,
    meta: r.meta,
    body: r.body,
    updatedAt: r.updated_at,
    updatedBy: r.updated_by,
  }));
}

export async function adminUpdateContentPost(collection: ContentCollection, slug: string, patch: PostPatch): Promise<AdminPostRow> {
  const supabase = getSupabase();
  if (!supabase) {
    const row = demo().find((r) => r.collection === collection && r.slug === slug);
    if (!row) throw new Error("원고를 찾을 수 없습니다.");
    const { body, ...fields } = patch;
    Object.assign(row, { meta: { ...row.meta, ...fields }, body, publishDate: patch.datePublished, updatedAt: new Date().toISOString() });
    return { ...row };
  }
  const { data, error } = await supabase.rpc("admin_update_content_post", { p_collection: collection, p_slug: slug, p_patch: patch });
  if (error) throw new Error(error.message);
  const r = data as { meta: Record<string, unknown>; body: string; publish_date: string };
  return { collection, slug, publishDate: r.publish_date, meta: r.meta, body: r.body, updatedAt: new Date().toISOString(), updatedBy: null };
}
