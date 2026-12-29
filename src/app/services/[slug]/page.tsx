import Link from "next/link";
import { ReadingPath } from "@/components/ReadingPath";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { RefundLanding } from "@/components/RefundLanding";
import { PressLanding } from "@/components/PressLanding";
import { BrandLogo } from "@/components/BrandLogo";
import { GroupTabs } from "@/components/GroupTabs";
import { JsonLd } from "@/components/JsonLd";
import { serviceLd, breadcrumbLd, OG_BASE } from "@/lib/seo";
import { PRICING } from "@/lib/pricing";
import { storeProducts } from "@/lib/store";
import { TrackedCta } from "@/components/TrackedCta";
import { ProductDetailBody } from "@/components/ProductDetailBody";
import {
  getProduct,
  getGroup,
  groupMembers,
  PRODUCT_SLUGS,
  PRODUCT_ALIASES,
  GROUP_KEYS,
  isPriceAmount,
} from "@/lib/products";

// Titles/descriptions for search & social sharing — products and groups.
export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const group = getGroup(slug);
  if (group) {
    return {
      title: group.name,
      description: group.summary.join(" "),
      alternates: { canonical: `/services/${slug}/` },
      openGraph: { ...OG_BASE, title: group.name, description: group.summary.join(" "), url: `/services/${slug}/` },
    };
  }
  const product = getProduct(slug);
  if (!product) return {};
  // Aliases (retired slugs) point search engines at the merged product.
  const url = `/services/${product.slug}/`;
  return {
    title: product.name,
    description: product.detail.subhead,
    alternates: { canonical: url },
    openGraph: { ...OG_BASE, title: product.name, description: product.detail.subhead, url },
  };
}

// Pre-render every product detail page and every group category page.
export function generateStaticParams() {
  return [...PRODUCT_SLUGS, ...Object.keys(PRODUCT_ALIASES), ...GROUP_KEYS].map((slug) => ({ slug }));
}

export default async function ServiceDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  // Group (category) page: shared hero + member tabs.
  const group = getGroup(slug);
  if (group) {
    const members = groupMembers(group);
    return (
      <>
        <JsonLd
          data={[
            breadcrumbLd([
              { name: "홈", path: "/" },
              { name: group.name, path: `/services/${slug}/` },
            ]),
            ...members.map(serviceLd),
          ]}
        />
        <SiteHeader />
        <main className="flex-1">
          <section className={`bg-gradient-to-b ${group.accent.gradient}`}>
            <div className="mx-auto max-w-4xl px-5 py-14 sm:py-20">
              <Link
                href="/#services"
                className="-my-2 inline-flex min-h-10 items-center text-sm text-slate-500 transition hover:text-slate-800"
              >
                ← 전체 서비스
              </Link>
              <div className="mt-6 flex items-start gap-4">
                <div
                  className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl text-3xl ${group.accent.iconBg}`}
                  aria-hidden="true"
                >
                  {group.icon}
                </div>
                <div>
                  <h1 className="text-2xl font-extrabold leading-tight text-slate-900 sm:text-4xl">
                    {group.name}
                  </h1>
                  <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-600 sm:text-base">
                    {group.summary.join(" ")}
                  </p>
                  <p className="mt-3 text-xs text-slate-500">
                    상품별 차이를 비교하거나 탭에서 세부 내용을 확인하세요.
                  </p>
                </div>
              </div>
            </div>
          </section>

          <section className="mx-auto max-w-4xl px-5 py-8" aria-label="상품별 비교">
            <h2 className="text-xl font-bold text-slate-900">어떤 서비스가 필요한가요?</h2>
            <ul className="mt-4 divide-y divide-slate-200">
              {members.map((m) => (
                <li key={m.slug} className="py-4">
                  <Link className="font-bold text-emerald-800 hover:underline" href={`/services/${m.slug}/`}>{m.name} 자세히 보기 →</Link>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">{m.detail.subhead}</p>
                </li>
              ))}
            </ul>
            <ReadingPath topic={slug} />
          </section>
          <GroupTabs members={members} />
        </main>
        <SiteFooter />
      </>
    );
  }

  const product = getProduct(slug);
  if (!product) notFound();

  // Products with dedicated landings.
  if (product.slug === "refund") {
    return (
      <>
        <JsonLd
          data={[
            breadcrumbLd([
              { name: "홈", path: "/" },
              { name: product.name, path: `/services/${product.slug}/` },
            ]),
            serviceLd(product),
          ]}
        />
        <SiteHeader />
        <RefundLanding />
        <SiteFooter />
      </>
    );
  }
  if (product.slug === "press") {
    return (
      <>
        <JsonLd
          data={[
            breadcrumbLd([
              { name: "홈", path: "/" },
              { name: product.name, path: `/services/${product.slug}/` },
            ]),
            serviceLd(product),
          ]}
        />
        <SiteHeader />
        <PressLanding />
        <div className="mx-auto max-w-5xl px-5 pb-10"><ReadingPath topic="press" /></div>
        <SiteFooter />
      </>
    );
  }

  const { detail, accent } = product;
  const storeEntries = storeProducts(PRICING).filter((entry) => entry.detailHref === `/services/${product.slug}/`);

  return (
    <>
      <JsonLd
        data={[
          breadcrumbLd([
            { name: "홈", path: "/" },
            { name: product.name, path: `/services/${product.slug}/` },
          ]),
          serviceLd(product),
        ]}
      />
      <SiteHeader />
      <main className="flex-1">
        {/* Hero */}
        <section className={`bg-gradient-to-b ${accent.gradient}`}>
          <div className="mx-auto max-w-4xl px-5 py-14 sm:py-20">
            <Link
                href="/#services"
                className="-my-2 inline-flex min-h-10 items-center text-sm text-slate-500 transition hover:text-slate-800"
              >
              ← 전체 서비스
            </Link>
            <div className="mt-6 flex items-start gap-4">
              {product.brand ? (
                <BrandLogo brand={product.brand} className="h-14 w-14 shrink-0 rounded-2xl shadow-sm" />
              ) : (
                <div
                  className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl text-3xl ${accent.iconBg}`}
                  aria-hidden="true"
                >
                  {product.icon}
                </div>
              )}
              <div>
                <span className={`inline-block rounded-full px-3 py-1 text-xs font-semibold ${accent.chip}`}>
                  {product.name}
                </span>
                <h1 className="mt-3 text-2xl font-extrabold leading-tight text-slate-900 sm:text-4xl">
                  {detail.headline}
                </h1>
                <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-600 sm:text-base">
                  {detail.subhead}
                </p>
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  {detail.fromPrice && (
                    <p className="inline-flex items-baseline gap-1.5 rounded-full bg-white/80 px-4 py-2 text-sm font-semibold text-slate-600 ring-1 ring-slate-200">
                      {isPriceAmount(detail.fromPrice) && "최소"}
                      <span className="num text-lg font-extrabold text-emerald-700">{detail.fromPrice}</span>
                      {isPriceAmount(detail.fromPrice) && "부터 ~"}
                    </p>
                  )}
                  {/* Above-the-fold jump to the page's order section */}
                  <TrackedCta
                    href="#order"
                    slug={product.slug}
                    className={`inline-flex min-h-12 items-center gap-2 rounded-xl px-7 py-3 text-base font-bold shadow-md transition focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 ${accent.button}`}
                  >
                    바로 주문하기 <span aria-hidden="true">↓</span>
                  </TrackedCta>
                </div>
                {storeEntries.length > 0 && (
                  <nav aria-label="상품별 단가와 옵션" className="mt-4 flex flex-wrap gap-x-4 gap-y-2">
                    {storeEntries.map((entry) => (
                      <Link key={entry.id} href={`/store/${entry.id}/`} className="tap text-sm font-semibold text-emerald-800 underline underline-offset-4">
                        {entry.title} 단가·옵션
                      </Link>
                    ))}
                  </nav>
                )}
              </div>
            </div>
          </div>
        </section>

        <ProductDetailBody product={product} />
        {(product.slug === "place" || product.slug === "consulting") && (
          <div className="mx-auto max-w-5xl px-5 pb-10"><ReadingPath topic={product.slug} /></div>
        )}
      </main>
      <SiteFooter />
    </>
  );
}
