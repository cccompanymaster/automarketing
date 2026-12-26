// 공지사항 상세. Terms-revision notices also show the current (pre-revision)
// terms in full, as 약관규제법 requires posting both together.

import type { Metadata } from "next";
import { JsonLd } from "@/components/JsonLd";
import { absoluteUrl } from "@/lib/seo";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { LegalContent } from "@/components/LegalContent";
import { renderMarkdown } from "@/lib/blog";
import { TERMS_PREVIOUS } from "@/lib/legal";
import { NOTICES, NOTICE_PATH, getNotice } from "@/lib/notices";

export const dynamicParams = false;

export function generateStaticParams() {
  return NOTICES.map((n) => ({ slug: n.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const notice = getNotice(slug);
  if (!notice) return {};
  // First lines of the notice as plain text, so each notice has its own search snippet.
  const description = notice.body
    .replace(/[#>*_`|[\]()-]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 140);
  return { title: notice.title, description, alternates: { canonical: `${NOTICE_PATH}${notice.slug}/` } };
}

export default async function NoticePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const notice = getNotice(slug);
  if (!notice) notFound();

  return (
    <>
      <JsonLd data={{ "@context": "https://schema.org", "@type": "Article", headline: notice.title, datePublished: notice.date, mainEntityOfPage: absoluteUrl(NOTICE_PATH + notice.slug + "/"), author: { "@type": "Organization", name: "마케팅방주", url: absoluteUrl("/") } }} />
      <SiteHeader />
      <main className="flex-1">
        <article className="mx-auto max-w-3xl px-5 py-14">
          <Link href={NOTICE_PATH} className="tap text-sm font-semibold text-emerald-700 hover:underline">
            ← 공지사항
          </Link>
          <div className="mt-4 flex items-center gap-1.5">
            {notice.important && (
              <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-bold text-rose-700">중요</span>
            )}
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
              {notice.category}
            </span>
          </div>
          <h1 className="mt-3 pr-28 text-2xl font-bold leading-snug text-slate-900 lg:pr-0">{notice.title}</h1>
          <p className="mt-2 text-sm text-slate-400">
            게시일 <time dateTime={notice.date}>{notice.date.replaceAll("-", ".")}</time>
          </p>

          <div
            className="post-body notice-body mt-8 border-t border-slate-100 pt-6"
            dangerouslySetInnerHTML={{ __html: renderMarkdown(notice.body) }}
          />

          {notice.attachPreviousTerms && (
            <details className="mt-12 rounded-2xl border border-slate-200 p-5">
              <summary className="cursor-pointer text-base font-bold text-slate-900">
                현행 약관 전문 보기 (2026년 9월 26일 시행)
              </summary>
              <div className="mt-4">
                <LegalContent doc={TERMS_PREVIOUS} />
              </div>
            </details>
          )}
          {NOTICES.length > 1 && (
            <nav aria-label="다른 공지사항" className="mt-10 border-t border-slate-200 pt-6">
              <h2 className="font-bold text-slate-900">다른 공지사항</h2>
              <ul className="mt-3 space-y-2">
                {NOTICES.filter((other) => other.slug !== slug).slice(0, 3).map((other) => (
                  <li key={other.slug}>
                    <Link href={`${NOTICE_PATH}${other.slug}/`} prefetch={false} className="inline-flex min-h-10 items-center gap-3 text-sm text-emerald-800 hover:underline">
                      <time className="shrink-0 text-xs text-slate-600" dateTime={other.date}>{other.date}</time>
                      {other.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          )}
        </article>
      </main>
      <SiteFooter />
    </>
  );
}
