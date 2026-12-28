// One post (blog or column): h1 = title, direct answer first, body
// (Markdown), visible FAQ, sources, related posts, change log. JSON-LD
// (BlogPosting + FAQPage + BreadcrumbList) comes from the same frontmatter.

import Link from "next/link";
import { ReadingPath, RelatedStore } from "@/components/ReadingPath";
import Image from "next/image";
import { blogPhoto, columnPhoto } from "@/lib/columnPhoto";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { JsonLd } from "@/components/JsonLd";
import { articleLinks, type Collection, type Post } from "@/lib/blog";
import { blogPostingLd, breadcrumbLd, faqLd } from "@/lib/seo";

const fmt = (d: string) => d.replace(/-/g, ".");

export function PostArticle({ post, collection: c }: { post: Post; collection: Collection }) {
  const photo = c.path === "/column/" ? columnPhoto(post.slug) : blogPhoto(post.slug);
  const { related, neighbors } = articleLinks(post, c);

  return (
    <>
      <JsonLd
        data={[
          blogPostingLd(post, c.path),
          faqLd(post.faq),
          breadcrumbLd([
            { name: "홈", path: "/" },
            { name: c.name, path: c.path },
            { name: post.title, path: `${c.path}${post.slug}/` },
          ]),
        ]}
      />
      <SiteHeader />
      <main className="flex-1 bg-white">
        <article className="mx-auto max-w-3xl px-5 pb-16 pt-8 sm:pt-12">
          <nav aria-label="이동 경로" className="text-sm text-slate-500">
            <ol className="flex flex-wrap items-center gap-1.5">
              <li>
                <Link href="/" className="tap hover:text-slate-800">
                  홈
                </Link>
              </li>
              <li aria-hidden="true">/</li>
              <li>
                <Link href={c.path} className="tap font-semibold text-emerald-700 hover:text-emerald-900">
                  {c.name}
                </Link>
              </li>
            </ol>
          </nav>

          <h1 className="mt-4 pr-16 text-2xl font-extrabold leading-snug text-slate-900 sm:text-3xl lg:pr-0">{post.title}</h1>
          <p className="mt-3 text-xs text-slate-500">
            {post.author} · 발행 <time dateTime={post.datePublished}>{fmt(post.datePublished)}</time>
            {post.dateModified !== post.datePublished && (
              <>
                {" "}
                · 수정 <time dateTime={post.dateModified}>{fmt(post.dateModified)}</time>
              </>
            )}{" "}
            · 데이터 기준일 {fmt(post.data_asof)}
          </p>

          {/* Direct answer — the sentence answer engines extract. */}
          <p className="mt-6 rounded-2xl bg-emerald-50 px-5 py-4 text-lg font-bold leading-relaxed text-emerald-950 ring-1 ring-emerald-100">
            {post.answer}
          </p>

          <figure className="my-6">
            <picture>
              <source media="(max-width: 520px)" srcSet={photo.thumbnail} />
              <Image src={photo.image} alt={photo.alt} width={1200} height={675} loading="eager" className="h-auto w-full rounded-xl" />
            </picture>
            <figcaption className="mt-2 text-xs text-slate-500">AI로 제작한 설명용 이미지</figcaption>
          </figure>

          <div className="post-body mt-2 [&_pre]:whitespace-pre-wrap [&_pre]:break-words" dangerouslySetInnerHTML={{ __html: post.html }} />

          <section aria-labelledby="post-faq" className="mt-10">
            <h2 id="post-faq" className="text-xl font-extrabold text-slate-900">
              자주 묻는 질문
            </h2>
            <dl className="mt-3 divide-y divide-slate-100 rounded-2xl ring-1 ring-slate-100">
              {post.faq.map((f) => (
                <div key={f.q} className="px-5 py-4">
                  <dt className="font-bold text-slate-900">{f.q}</dt>
                  <dd className="mt-1.5 text-sm leading-relaxed text-slate-600">{f.a}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section aria-labelledby="post-sources" className="mt-8 rounded-2xl bg-slate-50 px-5 py-4 text-sm">
            <h2 id="post-sources" className="font-bold text-slate-800">
              출처와 검수
            </h2>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-slate-600">
              {post.sources.map((s) => (
                <li key={s.url + s.name}>
                  <a href={s.url} target="_blank" rel="noopener noreferrer" className="tap underline underline-offset-2 hover:text-slate-900">
                    {s.name}
                  </a>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-slate-500">
              수치 검수: {post.reviewedBy} · 본문 수치 기준일 {fmt(post.data_asof)}
            </p>
            {post.changelog.length > 0 && (
              <ul className="mt-2 space-y-0.5 text-xs text-slate-400">
                {post.changelog.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            )}
          </section>

          <ReadingPath topic={post.slug} />
          {c.path === "/column/" && <RelatedStore slug={post.slug} />}
          {related.length > 0 && (
            <section aria-labelledby="post-related" className="mt-8">
              <h2 id="post-related" className="text-base font-bold text-slate-900">
                함께 보면 좋은 글
              </h2>
              <ul className="mt-2 space-y-2">
                {related.map((r) => (
                  <li key={r.slug}>
                    <Link href={`${c.path}${r.slug}/`} className="tap font-semibold text-emerald-700 underline underline-offset-2 hover:text-emerald-900">
                      {r.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {neighbors.length > 0 && (
            <nav aria-label={c.name + " 글 이동"} className="mt-8 divide-y divide-slate-100 border-y border-slate-200">
              {neighbors.map(({ label, article }) => (
                <Link key={article.slug} href={c.path + article.slug + "/"} prefetch={false}
                  className="flex items-baseline gap-4 py-3 text-sm hover:text-emerald-800">
                  <span className="shrink-0 text-slate-600">{label}</span>
                  <span className="break-keep font-semibold">{article.title}</span>
                </Link>
              ))}
            </nav>
          )}
        </article>
      </main>
      <SiteFooter />
    </>
  );
}
