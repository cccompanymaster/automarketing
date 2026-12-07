"use client";

// 콘텐츠: blog / column posts with their publish dates (scheduled ones go
// live on the daily 00:01 KST rebuild), the waiting topics from
// content/backlog.md, and a reader for manuscripts that are not public yet
// (loaded from /admin/content.json when this tab opens).

import Link from "next/link";
import { useEffect, useState } from "react";
import type { BacklogRow } from "@/lib/backlog";
import type { PostFaq, PostSource, PostStatus } from "@/lib/blog";

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

export interface Manuscript {
  collection: string;
  path: string;
  file: string;
  status: PostStatus;
  title: string;
  question: string;
  answer: string;
  description: string;
  datePublished: string;
  data_asof: string;
  reviewedBy: string;
  html: string;
  faq: PostFaq[];
  sources: PostSource[];
}

/** /admin/content.json */
export interface AdminContentDetail {
  asOf: string;
  waiting: BacklogRow[];
  manuscripts: Manuscript[];
}

export interface ContentPost {
  title: string;
  path: string;
  date: string;
  collection: string;
  scheduled: boolean;
}

export interface ContentSummary {
  /** Build date (KST) the list was made on. */
  asOf: string;
  collections: { name: string; path: string; published: number; scheduled: number }[];
  nextDate: string | null;
  nextCount: number;
  posts: ContentPost[];
  /** Waiting backlog topics by collection, and on-hold count. */
  waiting: { blog: number; column: number; hold: number };
}

/** The daily routine warns when this few column topics are left. */
export const LOW_COLUMN_TOPICS = 5;

export function AdminContent({ content }: { content: ContentSummary }) {
  const [detail, setDetail] = useState<AdminContentDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    fetch(`${BASE}/admin/content.json`, { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<AdminContentDetail>) : Promise.reject(new Error(String(r.status)))))
      .then((d) => alive && setDetail(d))
      .catch(() => alive && setError("원고·대기 주제를 불러오지 못했어요. 새로고침해 보세요."));
    return () => {
      alive = false;
    };
  }, []);
  const scheduled = content.posts.filter((p) => p.scheduled).reverse(); // soonest first
  const recent = content.posts.filter((p) => !p.scheduled).slice(0, 20);
  const list = (rows: ContentPost[], empty: string) =>
    rows.length === 0 ? (
      <p className="px-5 py-5 text-sm text-slate-400">{empty}</p>
    ) : (
      <ul className="divide-y divide-slate-50">
        {rows.map((p) => (
          <li key={p.path} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-2.5 text-sm">
            <span className="num w-24 shrink-0 text-xs text-slate-400">{p.date}</span>
            <span className="shrink-0 rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-600">{p.collection}</span>
            {p.scheduled ? (
              <span className="min-w-0 flex-1 truncate text-slate-700">{p.title}</span>
            ) : (
              <Link href={p.path} className="min-w-0 flex-1 truncate text-slate-800 hover:text-emerald-700 hover:underline">
                {p.title}
              </Link>
            )}
          </li>
        ))}
      </ul>
    );

  return (
    <div className="mt-6 space-y-4">
      <section className="grid gap-3 sm:grid-cols-3">
        {content.collections.map((c) => (
          <Link key={c.name} href={c.path} className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-100 hover:ring-emerald-300">
            <p className="text-xs font-semibold text-slate-500">{c.name}</p>
            <p className="num mt-1 text-2xl font-extrabold text-slate-900">{c.published}편</p>
            <p className="text-[11px] text-slate-400">공개 · 예약 {c.scheduled}편</p>
          </Link>
        ))}
        <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-100">
          <p className="text-xs font-semibold text-slate-500">자동 발행</p>
          <p className="mt-1 text-sm font-bold text-slate-800">매일 블로그 2 + 칼럼 2 예약</p>
          <p className="mt-1 text-[11px] leading-snug text-slate-400">예약 글은 공개일 00:01(한국 시간) 배포 때 사이트·사이트맵·RSS에 올라가요.</p>
        </div>
      </section>

      <Manuscripts detail={detail} error={error} fallback={list(scheduled, "예약된 글이 없어요.")} count={scheduled.length} />

      <WaitingTopics detail={detail} error={error} summary={content.waiting} />

      <section className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-100">
        <h2 className="border-b border-slate-100 px-5 py-3 text-sm font-extrabold text-slate-900">최근 공개된 글</h2>
        {list(recent, "공개된 글이 없어요.")}
      </section>

      <p className="text-[11px] text-slate-400">
        {content.asOf} 배포 기준 목록이에요. 공지사항은{" "}
        <Link href="/notice/" className="underline">
          공지사항
        </Link>
        에서 확인하고, 글 추가·수정은 저장소의 content 폴더에서 해요.
      </p>
    </div>
  );
}

const STATUS_LABEL: Partial<Record<PostStatus, string>> = { draft: "초안", review: "검토중" };

function Manuscripts({ detail, error, fallback, count }: { detail: AdminContentDetail | null; error: string | null; fallback: React.ReactNode; count: number }) {
  const [open, setOpen] = useState<string | null>(null);
  const rows = detail?.manuscripts ?? [];
  return (
    <section className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-100">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-100 px-5 py-3">
        <h2 className="text-sm font-extrabold text-slate-900">예약 원고 ({detail ? rows.length : count})</h2>
        <p className="text-[11px] text-slate-400">제목을 누르면 공개 전 원고를 읽을 수 있어요.</p>
      </div>
      {!detail ? (
        <>
          {error && <p className="px-5 pt-3 text-xs text-rose-600">{error}</p>}
          {fallback}
        </>
      ) : rows.length === 0 ? (
        <p className="px-5 py-5 text-sm text-slate-400">공개 전 원고가 없어요.</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {rows.map((m) => {
            const isOpen = open === m.path;
            return (
              <li key={m.path}>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpen(isOpen ? null : m.path)}
                  className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 px-5 py-3 text-left text-sm hover:bg-slate-50"
                >
                  <span className="num w-24 shrink-0 text-xs text-slate-400">{m.datePublished}</span>
                  <span className="shrink-0 rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-600">{m.collection}</span>
                  {STATUS_LABEL[m.status] && (
                    <span className="shrink-0 rounded-md bg-amber-50 px-1.5 py-0.5 text-[11px] font-semibold text-amber-700">{STATUS_LABEL[m.status]}</span>
                  )}
                  <span className="order-last min-w-0 basis-full font-semibold text-slate-800 sm:order-none sm:basis-0 sm:flex-1">{m.title}</span>
                  <span aria-hidden="true" className="ml-auto shrink-0 text-xs text-slate-400 sm:ml-0">{isOpen ? "접기 ▲" : "원고 보기 ▼"}</span>
                </button>
                {isOpen && <ManuscriptView m={m} />}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function ManuscriptView({ m }: { m: Manuscript }) {
  return (
    <div className="border-t border-slate-100 bg-slate-50/60 px-5 py-5">
      <dl className="grid gap-x-4 gap-y-1 text-xs text-slate-500 sm:grid-cols-[auto_1fr]">
        <dt className="font-semibold">검색 질문</dt>
        <dd className="text-slate-700">{m.question}</dd>
        <dt className="font-semibold">공개 주소</dt>
        <dd className="break-all text-slate-700">{m.path}</dd>
        <dt className="font-semibold">원고 파일</dt>
        <dd className="break-all text-slate-700">{m.file}</dd>
        <dt className="font-semibold">기준일·검수</dt>
        <dd className="text-slate-700">
          {m.data_asof} · {m.reviewedBy}
        </dd>
      </dl>

      <article className="mt-4 rounded-xl bg-white p-4 ring-1 ring-slate-100 sm:p-6">
        <h3 className="text-lg font-extrabold leading-snug text-slate-900">{m.title}</h3>
        <p className="mt-2 text-xs leading-relaxed text-slate-500">{m.description}</p>
        <p className="mt-4 rounded-lg bg-emerald-50 px-4 py-3 text-sm font-semibold leading-relaxed text-emerald-900">{m.answer}</p>
        <div className="post-body mt-2" dangerouslySetInnerHTML={{ __html: m.html }} />
        {m.faq.length > 0 && (
          <div className="mt-6">
            <h4 className="text-sm font-extrabold text-slate-900">자주 묻는 질문</h4>
            <dl className="mt-2 space-y-2 text-sm">
              {m.faq.map((f) => (
                <div key={f.q}>
                  <dt className="font-semibold text-slate-800">Q. {f.q}</dt>
                  <dd className="mt-0.5 text-slate-600">{f.a}</dd>
                </div>
              ))}
            </dl>
          </div>
        )}
        {m.sources.length > 0 && (
          <div className="mt-6 text-xs text-slate-500">
            <h4 className="font-semibold text-slate-700">출처</h4>
            <ul className="mt-1 list-disc space-y-0.5 pl-4">
              {m.sources.map((s) => (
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
      <p className="mt-3 text-[11px] text-slate-400">고칠 내용이 있으면 원고 파일 이름과 함께 말씀해 주세요. 공개일 00:01 배포 전까지 반영돼요.</p>
    </div>
  );
}

function WaitingTopics({ detail, error, summary }: { detail: AdminContentDetail | null; error: string | null; summary: ContentSummary["waiting"] }) {
  const [filter, setFilter] = useState<"칼럼" | "블로그" | "hold">("칼럼");
  const rows = (detail?.waiting ?? []).filter((r) => (filter === "hold" ? r.state === "hold" : r.state === "backlog" && r.collection === filter));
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
      {!detail ? (
        <p className="px-5 py-5 text-sm text-slate-400">{error ?? "불러오는 중…"}</p>
      ) : rows.length === 0 ? (
        <p className="px-5 py-5 text-sm text-slate-400">
          {filter === "블로그" ? "블로그는 대기 목록 없이 매일 공식 출처로 확인되는 주제를 골라 써요." : "대기 주제가 없어요."}
        </p>
      ) : (
        <ol className="divide-y divide-slate-50">
          {rows.map((r, i) => (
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
