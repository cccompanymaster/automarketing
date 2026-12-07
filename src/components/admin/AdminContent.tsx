"use client";

// 콘텐츠: published posts (from the build), manuscripts that are not public
// yet (database, admin-only — read and edit them here), and the waiting
// topics from content/backlog.md. Scheduled manuscripts never ship in the
// site or the public repository; the deploy pulls each one on its date.

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import type { BacklogRow } from "@/lib/backlog";
import { validatePost, type PostFaq } from "@/lib/postGate";
import { knownPathsOn, type DatedPath } from "@/lib/postPaths";
import {
  adminContentPosts,
  adminUpdateContentPost,
  COLLECTION_NAME,
  COLLECTION_PATH,
  dbRowToPost,
  type AdminPostRow,
  type ContentCollection,
  type PostPatch,
} from "@/lib/contentPosts";

export interface ContentPost {
  title: string;
  path: string;
  date: string;
  collection: string;
}

export interface ContentSummary {
  /** Build date (KST) the list was made on. */
  asOf: string;
  collections: { key: ContentCollection; name: string; path: string; published: number }[];
  /** Published posts from the repository, newest first. */
  posts: ContentPost[];
  /** Waiting / on-hold backlog topics in priority order. */
  waitingRows: BacklogRow[];
  waiting: { blog: number; column: number; hold: number };
  /** Static pages + repository posts, for checking links in the editor. */
  staticPaths: string[];
  repoPosts: (DatedPath & { slug: string; collection: ContentCollection })[];
}

/** The daily routine warns when this few column topics are left. */
export const LOW_COLUMN_TOPICS = 5;

export const kstToday = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);

/** Database manuscripts (admin only). `rows` is null in demo mode. */
export function useContentPosts() {
  const [rows, setRows] = useState<AdminPostRow[] | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    adminContentPosts()
      .then((r) => alive && setRows(r))
      .catch((e) => {
        if (!alive) return;
        setRows([]);
        setError(e instanceof Error ? e.message : "원고를 불러오지 못했어요.");
      });
    return () => {
      alive = false;
    };
  }, []);
  const replace = useCallback((row: AdminPostRow) => {
    setRows((prev) => prev?.map((r) => (r.collection === row.collection && r.slug === row.slug ? row : r)));
  }, []);
  return { rows, error, replace };
}

/** Upcoming manuscripts, soonest first. */
export function upcomingOf(rows: AdminPostRow[] | null | undefined, today = kstToday()) {
  return (rows ?? []).filter((r) => r.publishDate > today).sort((a, b) => a.publishDate.localeCompare(b.publishDate));
}

export function AdminContent({ content }: { content: ContentSummary }) {
  const { rows, error, replace } = useContentPosts();
  const today = kstToday();
  const upcoming = upcomingOf(rows, today);
  const dbPublished = (rows ?? []).filter((r) => r.publishDate <= today);

  return (
    <div className="mt-6 space-y-4">
      <section className="grid gap-3 sm:grid-cols-3">
        {content.collections.map((c) => (
          <Link key={c.name} href={c.path} className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-100 hover:ring-emerald-300">
            <p className="text-xs font-semibold text-slate-500">{c.name}</p>
            <p className="num mt-1 text-2xl font-extrabold text-slate-900">{c.published + dbPublished.filter((r) => r.collection === c.key).length}편</p>
            <p className="text-[11px] text-slate-400">공개 · 예약 {upcoming.filter((r) => r.collection === c.key).length}편</p>
          </Link>
        ))}
        <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-100">
          <p className="text-xs font-semibold text-slate-500">자동 발행</p>
          <p className="mt-1 text-sm font-bold text-slate-800">매일 블로그 2 + 칼럼 2 예약</p>
          <p className="mt-1 text-[11px] leading-snug text-slate-400">예약 원고는 관리자만 볼 수 있고, 공개일 00:01(한국 시간) 배포 때 사이트에 올라가요.</p>
        </div>
      </section>

      <Manuscripts title={`예약 원고 (${rows === undefined ? "…" : upcoming.length})`} rows={rows} list={upcoming} error={error} content={content} onSaved={replace} empty="예약된 원고가 없어요." />

      <WaitingTopics rows={content.waitingRows} summary={content.waiting} />

      {dbPublished.length > 0 && (
        <Manuscripts title={`데이터베이스에서 공개된 글 (${dbPublished.length})`} rows={rows} list={dbPublished} error={null} content={content} onSaved={replace} empty="" published />
      )}

      <section className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-100">
        <h2 className="border-b border-slate-100 px-5 py-3 text-sm font-extrabold text-slate-900">최근 공개된 글 (저장소)</h2>
        <ul className="divide-y divide-slate-50">
          {content.posts.slice(0, 20).map((p) => (
            <li key={p.path} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-2.5 text-sm">
              <span className="num w-24 shrink-0 text-xs text-slate-400">{p.date}</span>
              <span className="shrink-0 rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-600">{p.collection}</span>
              <Link href={p.path} className="min-w-0 flex-1 truncate text-slate-800 hover:text-emerald-700 hover:underline">
                {p.title}
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <p className="text-[11px] text-slate-400">
        공개된 목록은 {content.asOf} 배포 기준이에요. 공지사항은{" "}
        <Link href="/notice/" className="underline">
          공지사항
        </Link>
        에서 확인해요.
      </p>
    </div>
  );
}

function Manuscripts({
  title,
  rows,
  list,
  error,
  content,
  onSaved,
  empty,
  published = false,
}: {
  title: string;
  rows: AdminPostRow[] | null | undefined;
  list: AdminPostRow[];
  error: string | null;
  content: ContentSummary;
  onSaved: (r: AdminPostRow) => void;
  empty: string;
  published?: boolean;
}) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <section className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-100">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-100 px-5 py-3">
        <h2 className="text-sm font-extrabold text-slate-900">{title}</h2>
        <p className="text-[11px] text-slate-400">{published ? "고치면 다음 배포(매일 00:01)에 반영돼요." : "제목을 눌러 원고를 읽고 고칠 수 있어요. 관리자만 볼 수 있어요."}</p>
      </div>
      {error && <p className="px-5 pt-3 text-xs text-rose-600">{error}</p>}
      {rows === undefined ? (
        <p className="px-5 py-5 text-sm text-slate-400">불러오는 중…</p>
      ) : rows === null ? (
        <p className="px-5 py-5 text-sm text-slate-400">데이터베이스가 연결된 사이트에서만 원고를 볼 수 있어요.</p>
      ) : list.length === 0 ? (
        <p className="px-5 py-5 text-sm text-slate-400">{empty}</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {list.map((m) => {
            const id = `${m.collection}/${m.slug}`;
            const isOpen = open === id;
            return (
              <li key={id}>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpen(isOpen ? null : id)}
                  className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 px-5 py-3 text-left text-sm hover:bg-slate-50"
                >
                  <span className="num w-24 shrink-0 text-xs text-slate-400">{m.publishDate}</span>
                  <span className="shrink-0 rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-600">{COLLECTION_NAME[m.collection]}</span>
                  <span className="order-last min-w-0 basis-full font-semibold text-slate-800 sm:order-none sm:basis-0 sm:flex-1">{String(m.meta.title ?? m.slug)}</span>
                  <span aria-hidden="true" className="ml-auto shrink-0 text-xs text-slate-400 sm:ml-0">
                    {isOpen ? "접기 ▲" : "원고 보기 ▼"}
                  </span>
                </button>
                {isOpen && <Manuscript row={m} all={rows} content={content} onSaved={onSaved} published={published} />}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

const toPatch = (row: AdminPostRow): PostPatch => ({
  title: String(row.meta.title ?? ""),
  question: String(row.meta.question ?? ""),
  answer: String(row.meta.answer ?? ""),
  description: String(row.meta.description ?? ""),
  thumb: String(row.meta.thumb ?? ""),
  emoji: String(row.meta.emoji ?? ""),
  faq: ((row.meta.faq as PostFaq[]) ?? []).map((f) => ({ q: f.q, a: f.a })),
  datePublished: row.publishDate,
  body: row.body,
});

function Manuscript({
  row,
  all,
  content,
  onSaved,
  published,
}: {
  row: AdminPostRow;
  all: AdminPostRow[];
  content: ContentSummary;
  onSaved: (r: AdminPostRow) => void;
  published: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<PostPatch>(() => toPatch(row));
  const [saving, setSaving] = useState(false);
  const set = <K extends keyof PostPatch>(k: K, v: PostPatch[K]) => setForm((f) => ({ ...f, [k]: v }));

  // Preview + publish-gate check of what is in the form right now.
  const draft = useMemo(
    () => dbRowToPost({ collection: row.collection, slug: row.slug, meta: { ...row.meta, ...form, faq: form.faq }, body: form.body }),
    [row, form],
  );
  const problems = useMemo(() => {
    const dated: DatedPath[] = [
      ...content.repoPosts,
      ...all
        .filter((r) => !(r.collection === row.collection && r.slug === row.slug))
        .map((r) => ({ path: `${COLLECTION_PATH[r.collection]}${r.slug}/`, date: r.publishDate })),
      { path: `${COLLECTION_PATH[row.collection]}${row.slug}/`, date: form.datePublished },
    ];
    const slugs = new Set([
      ...content.repoPosts.filter((p) => p.collection === row.collection).map((p) => p.slug),
      ...all.filter((r) => r.collection === row.collection).map((r) => r.slug),
    ]);
    const list = validatePost(draft, {
      knownPaths: knownPathsOn(form.datePublished, dated, content.staticPaths),
      allSlugs: slugs,
      hubPath: COLLECTION_PATH[row.collection],
    });
    if (!published && form.datePublished <= kstToday()) list.push("공개일은 내일 이후로만 정할 수 있어요");
    return list;
  }, [draft, form.datePublished, all, row, content, published]);

  const save = async () => {
    setSaving(true);
    try {
      const saved = await adminUpdateContentPost(row.collection, row.slug, form);
      onSaved(saved);
      setForm(toPatch(saved));
      setEditing(false);
      toast.success(published ? "저장했어요. 다음 배포(00:01)에 사이트에 반영돼요." : "저장했어요.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "저장하지 못했어요.");
    } finally {
      setSaving(false);
    }
  };

  const view = editing ? draft : dbRowToPost(row);
  const len = (s: string) => [...s].length;

  return (
    <div className="border-t border-slate-100 bg-slate-50/60 px-5 py-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <dl className="grid min-w-0 gap-x-4 gap-y-1 text-xs text-slate-500 sm:grid-cols-[auto_1fr]">
          <dt className="font-semibold">공개 주소</dt>
          <dd className="break-all text-slate-700">{`${COLLECTION_PATH[row.collection]}${row.slug}/`}</dd>
          <dt className="font-semibold">기준일·검수</dt>
          <dd className="text-slate-700">
            {view.data_asof} · {view.reviewedBy}
          </dd>
          <dt className="font-semibold">마지막 저장</dt>
          <dd className="text-slate-700">
            {new Date(row.updatedAt).toLocaleString("ko-KR")}
            {row.updatedBy ? ` · ${row.updatedBy}` : ""}
          </dd>
        </dl>
        {!editing && (
          <button type="button" onClick={() => setEditing(true)} className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-bold text-white hover:bg-slate-700">
            ✏️ 원고 수정
          </button>
        )}
      </div>

      {editing && (
        <div className="mt-4 space-y-3 rounded-xl bg-white p-4 ring-1 ring-slate-200 sm:p-5">
          <Field label="제목" count={`${len(form.title)}/60`}>
            <input value={form.title} onChange={(e) => set("title", e.target.value)} className={INPUT} />
          </Field>
          <Field label="검색 질문 (이 글이 답하는 검색어)">
            <input value={form.question} onChange={(e) => set("question", e.target.value)} className={INPUT} />
          </Field>
          <Field label="핵심 답변 (글 맨 위 초록 상자)" count={`${len(form.answer)}/80`}>
            <textarea value={form.answer} onChange={(e) => set("answer", e.target.value)} rows={2} className={INPUT} />
          </Field>
          <Field label="요약 설명 (검색 결과 설명)" count={`${len(form.description)}자 · 70~160`}>
            <textarea value={form.description} onChange={(e) => set("description", e.target.value)} rows={3} className={INPUT} />
          </Field>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="썸네일 문구 (| 로 줄바꿈)">
              <input value={form.thumb} onChange={(e) => set("thumb", e.target.value)} className={INPUT} />
            </Field>
            <Field label="이모지">
              <input value={form.emoji} onChange={(e) => set("emoji", e.target.value)} className={INPUT} />
            </Field>
            <Field label="공개일">
              <input type="date" value={form.datePublished} disabled={published} onChange={(e) => set("datePublished", e.target.value)} className={INPUT} />
            </Field>
          </div>
          <Field label="본문 (Markdown — ## 소제목, | 표 |, [링크](/blog/...))" count={`기준일 ${view.data_asof} 포함 필수`}>
            <textarea value={form.body} onChange={(e) => set("body", e.target.value)} rows={18} className={`${INPUT} font-mono text-[13px] leading-relaxed`} />
          </Field>
          <fieldset className="space-y-2">
            <legend className="text-xs font-semibold text-slate-600">자주 묻는 질문 (2개 이상)</legend>
            {form.faq.map((f, i) => (
              <div key={i} className="space-y-1.5 rounded-lg bg-slate-50 p-2.5">
                <input
                  aria-label={`질문 ${i + 1}`}
                  value={f.q}
                  onChange={(e) => set("faq", form.faq.map((x, j) => (j === i ? { ...x, q: e.target.value } : x)))}
                  placeholder="질문"
                  className={INPUT}
                />
                <textarea
                  aria-label={`답 ${i + 1}`}
                  value={f.a}
                  onChange={(e) => set("faq", form.faq.map((x, j) => (j === i ? { ...x, a: e.target.value } : x)))}
                  placeholder="답"
                  rows={2}
                  className={INPUT}
                />
                <button type="button" onClick={() => set("faq", form.faq.filter((_, j) => j !== i))} className="text-[11px] font-semibold text-rose-600">
                  이 질문 삭제
                </button>
              </div>
            ))}
            <button type="button" onClick={() => set("faq", [...form.faq, { q: "", a: "" }])} className="text-xs font-semibold text-emerald-700">
              + 질문 추가
            </button>
          </fieldset>

          {problems.length > 0 ? (
            <ul className="space-y-0.5 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {problems.map((p) => (
                <li key={p}>• {p}</li>
              ))}
            </ul>
          ) : (
            <p className="rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-800">발행 검사 통과 — 저장할 수 있어요.</p>
          )}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => void save()}
              disabled={saving || problems.length > 0}
              className="rounded-lg bg-emerald-600 px-5 py-2 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-40"
            >
              {saving ? "저장 중…" : "저장"}
            </button>
            <button
              type="button"
              onClick={() => {
                setForm(toPatch(row));
                setEditing(false);
              }}
              className="rounded-lg bg-white px-4 py-2 text-sm font-semibold text-slate-600 ring-1 ring-slate-200"
            >
              취소
            </button>
          </div>
          <p className="text-[11px] text-slate-400">아래 미리보기는 입력 중인 내용이에요.</p>
        </div>
      )}

      <article className="mt-4 rounded-xl bg-white p-4 ring-1 ring-slate-100 sm:p-6">
        <h3 className="text-lg font-extrabold leading-snug text-slate-900">{view.title}</h3>
        <p className="mt-2 text-xs leading-relaxed text-slate-500">{view.description}</p>
        <p className="mt-4 rounded-lg bg-emerald-50 px-4 py-3 text-sm font-semibold leading-relaxed text-emerald-900">{view.answer}</p>
        <div className="post-body mt-2" dangerouslySetInnerHTML={{ __html: view.html }} />
        {view.faq.length > 0 && (
          <div className="mt-6">
            <h4 className="text-sm font-extrabold text-slate-900">자주 묻는 질문</h4>
            <dl className="mt-2 space-y-2 text-sm">
              {view.faq.map((f, i) => (
                <div key={i}>
                  <dt className="font-semibold text-slate-800">Q. {f.q}</dt>
                  <dd className="mt-0.5 text-slate-600">{f.a}</dd>
                </div>
              ))}
            </dl>
          </div>
        )}
        {view.sources.length > 0 && (
          <div className="mt-6 text-xs text-slate-500">
            <h4 className="font-semibold text-slate-700">출처</h4>
            <ul className="mt-1 list-disc space-y-0.5 pl-4">
              {view.sources.map((s) => (
                <li key={s.url}>
                  <a href={s.url} target="_blank" rel="noopener noreferrer" className="break-all underline hover:text-emerald-700">
                    {s.name}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}
      </article>
    </div>
  );
}

const INPUT = "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-emerald-400 focus:outline-none disabled:bg-slate-100 disabled:text-slate-400";

function Field({ label, count, children }: { label: string; count?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="flex items-baseline justify-between gap-2 text-xs font-semibold text-slate-600">
        {label}
        {count && <span className="num font-normal text-slate-400">{count}</span>}
      </span>
      <span className="mt-1 block">{children}</span>
    </label>
  );
}

function WaitingTopics({ rows, summary }: { rows: BacklogRow[]; summary: ContentSummary["waiting"] }) {
  const [filter, setFilter] = useState<"칼럼" | "블로그" | "hold">("칼럼");
  const shown = rows.filter((r) => (filter === "hold" ? r.state === "hold" : r.state === "backlog" && r.collection === filter));
  const chips: { key: typeof filter; label: string; n: number }[] = [
    { key: "칼럼", label: "칼럼 대기", n: summary.column },
    { key: "블로그", label: "블로그 대기", n: summary.blog },
    { key: "hold", label: "보류", n: summary.hold },
  ];
  return (
    <section className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-100">
      <div className="border-b border-slate-100 px-5 py-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-sm font-extrabold text-slate-900">대기 주제</h2>
          <p className="text-[11px] text-slate-400">매일 작업이 위에서부터 골라 써요 · 시즌 주제는 적힌 시기에만</p>
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="대기 주제 구분">
          {chips.map((c) => (
            <button
              key={c.key}
              type="button"
              aria-pressed={filter === c.key}
              onClick={() => setFilter(c.key)}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                filter === c.key ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {c.label} <span className="num">{c.n}</span>
            </button>
          ))}
        </div>
        {summary.column <= LOW_COLUMN_TOPICS && (
          <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">칼럼 대기 주제가 {summary.column}개 남았어요. 새 주제를 추가해 주세요.</p>
        )}
      </div>
      {shown.length === 0 ? (
        <p className="px-5 py-5 text-sm text-slate-400">
          {filter === "블로그" ? "블로그는 대기 목록 없이 매일 공식 출처로 확인되는 주제를 골라 써요." : "대기 주제가 없어요."}
        </p>
      ) : (
        <ol className="divide-y divide-slate-50">
          {shown.map((r, i) => (
            <li key={r.question} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 px-5 py-2.5 text-sm">
              <span className="num w-6 shrink-0 text-right text-xs text-slate-400">{i + 1}</span>
              <span className="min-w-0 flex-1 font-semibold text-slate-800">{r.question}</span>
              <span className="w-full pl-9 text-xs text-slate-500 sm:w-auto sm:pl-0">{r.state === "hold" ? r.url || r.basis : r.basis}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
