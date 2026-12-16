import Link from "next/link";
import Image from "next/image";
import { blogPhoto, columnPhoto } from "@/lib/columnPhoto";
import type { Post } from "@/lib/blog";

const fmt = (d: string) => d.replace(/-/g, ".");

export function PostCard({ post, href }: { post: Post; href: string }) {
  const photo = href.startsWith("/column/") ? columnPhoto(post.slug) : blogPhoto(post.slug);
  return (
    <Link
      href={href}
      className="group flex h-full flex-col overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-100 transition hover:-translate-y-0.5 hover:shadow-lg hover:ring-emerald-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
    >
      <Image src={photo.thumbnail} alt="" width={480} height={270} className="h-auto w-full" />
      <div className="flex flex-1 flex-col p-4">
        <h2 className="line-clamp-2 text-base font-bold leading-snug text-slate-900 group-hover:text-emerald-800">{post.title}</h2>
        <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-slate-500">{post.answer}</p>
        <p className="mt-auto pt-3 text-xs text-slate-400">
          <time dateTime={post.datePublished}>{fmt(post.datePublished)}</time> · 기준일 {fmt(post.data_asof)}
        </p>
      </div>
    </Link>
  );
}
