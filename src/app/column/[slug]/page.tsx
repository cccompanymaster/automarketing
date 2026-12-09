// A 마케팅 칼럼 post — same view and gate as the blog (see PostArticle).

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PostArticle } from "@/components/PostArticle";
import { COLUMN, getPost, getPublishedPosts } from "@/lib/blog";
import { columnPhoto } from "@/lib/columnPhoto";
import { OG_BASE, absoluteUrl } from "@/lib/seo";

export const dynamicParams = false;

export function generateStaticParams() {
  return getPublishedPosts(COLUMN).map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const post = getPost(slug, COLUMN);
  if (!post) return {};
  const url = `${COLUMN.path}${post.slug}/`;
  return {
    title: post.title,
    description: post.description,
    alternates: { canonical: url, types: { "application/rss+xml": "/feed.xml" } },
    twitter: { card: "summary_large_image", images: [absoluteUrl(columnPhoto(slug).image)] },
    openGraph: {
      ...OG_BASE,
      type: "article",
      images: [{ url: absoluteUrl(columnPhoto(slug).image), width: 1200, height: 675, alt: columnPhoto(slug).alt }],
      title: post.title,
      description: post.description,
      url,
      publishedTime: post.datePublished,
      modifiedTime: post.dateModified,
    },
  };
}

export default async function ColumnPostPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const post = getPost(slug, COLUMN);
  if (!post) notFound();
  return <PostArticle post={post} collection={COLUMN} />;
}
