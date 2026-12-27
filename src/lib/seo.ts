// Structured data (JSON-LD) — the same 상위노출 logic we sell, applied to our
// own site. Two audiences:
//   1) 검색엔진: Organization / WebSite / Service / BreadcrumbList so listings
//      can show rich results instead of a bare blue link.
//   2) 생성형 AI(AEO): FAQPage + explicit prices/areaServed give answer engines
//      quotable, attributable facts — the thing our AI 인용 product is about.
//
// Everything is derived from the existing catalog so the markup can never
// drift from what the page actually says.

import { blogPhoto, columnPhoto } from "./columnPhoto";
import { COMPANY } from "@/lib/company";
import { displayPrice, packSize, productPricingItems, type PricingItem } from "@/lib/pricing";
import { PRESS_CATEGORIES } from "@/lib/press";
import type { Product } from "@/lib/products";
import type { StoreProduct } from "@/lib/store";

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://selfmarketing.ai.kr").replace(
  /\/$/,
  "",
);

export const absoluteUrl = (path: string) => `${SITE_URL}${path.startsWith("/") ? path : `/${path}`}`;

/**
 * Open Graph fields every page shares. Next.js replaces (not merges) a parent's
 * openGraph when a page sets its own, so pages spread this in to keep the
 * preview image, site name and locale.
 */
export const OG_BASE = {
  type: "website" as const,
  locale: "ko_KR",
  siteName: "마케팅방주",
  images: [
    {
      url: `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/og.png`,
      width: 1200,
      height: 630,
      alt: "마케팅방주",
    },
  ],
};

/** Parse "30,000원" / "1타당 25원" → 30000 / 25. Returns null for 견적-only copy. */
export function parseKrw(text: string | undefined): number | null {
  if (!text) return null;
  const m = text.replace(/,/g, "").match(/(\d+)원/);
  return m ? Number(m[1]) : null;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = Record<string, any>;

/** Global Organization node id — every page references it, never redeclares. */
export const ORG_ID = `${SITE_URL}/#organization`;

/** Blog post node (BlogPosting). Built from the same frontmatter the page renders. */
export function blogPostingLd(p: {
  slug: string;
  title: string;
  description: string;
  datePublished: string;
  dateModified: string;
  author: string;
  question: string;
  answer: string;
  sources: { name: string; url: string }[];
}, basePath = "/blog/"): Json {
  const url = absoluteUrl(`${basePath}${p.slug}/`);
  return {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    "@id": `${url}#post`,
    headline: p.title,
    description: p.description,
    url,
    mainEntityOfPage: url,
    datePublished: p.datePublished,
    dateModified: p.dateModified,
    inLanguage: "ko-KR",
    about: p.question,
    abstract: p.answer,
    citation: p.sources.filter((s) => /^https?:\/\//i.test(s.url)).map((s) => ({
      "@type": "CreativeWork", name: s.name, url: s.url,
    })),
    author: { "@type": "Organization", name: p.author, url: absoluteUrl(basePath) },
    publisher: { "@id": ORG_ID },
    image: absoluteUrl(basePath === "/column/" ? columnPhoto(p.slug).image : blogPhoto(p.slug).image),
  };
}

/** Publisher identity — reused by every other node via @id. */
export function organizationLd(): Json {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": `${SITE_URL}/#organization`,
    name: COMPANY.serviceName,
    legalName: COMPANY.companyName,
    url: SITE_URL,
    email: COMPANY.email,
    ...(COMPANY.phone ? { telephone: COMPANY.phone } : {}),
    founder: { "@type": "Person", name: COMPANY.ceo },
    taxID: COMPANY.businessRegistrationNumber,
    address: {
      "@type": "PostalAddress",
      addressCountry: "KR",
      addressLocality: COMPANY.addressLocality,
      streetAddress: COMPANY.address,
    },
    areaServed: { "@type": "Country", name: "대한민국" },
    sameAs: COMPANY.channels.filter((c) => c.sameAs).map((c) => c.url),
    knowsAbout: [
      "네이버 플레이스 상위노출",
      "네이버 블로그 상위노출",
      "쇼핑 검색 광고",
      "카카오맵 트렌드 랭킹",
      "당근 비즈프로필 마케팅",
      "AI 검색 최적화(AEO)",
      "광고비 환급",
    ],
  };
}

/** Site node — enables sitelinks/search box eligibility. */
export function webSiteLd(): Json {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": `${SITE_URL}/#website`,
    url: SITE_URL,
    name: COMPANY.serviceName,
    inLanguage: "ko-KR",
    publisher: { "@id": `${SITE_URL}/#organization` },
  };
}

/** Q&A block — the format answer engines quote most readily. */
export function faqLd(items: readonly { q: string; a: string }[]): Json {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: { "@type": "Answer", text: f.a },
    })),
  };
}

export function breadcrumbLd(trail: { name: string; path: string }[]): Json {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: trail.map((t, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: t.name,
      item: absoluteUrl(t.path),
    })),
  };
}

/** Smallest order counted in the displayed unit: 50건 → 50, 100타 × 7일 → 700, one 1,000건 bundle → 1000. */
const minPieces = (row: PricingItem) => (row.minQty ?? 1) * (row.daily?.dayStep ?? 1) * packSize(row);

/** Publish the rate table shown on the service page, including units and minimum quantities. */
function serviceOffers(product: Product): Json[] {
  if (product.slug === "press") {
    return PRESS_CATEGORIES.map((category) => ({
      "@type": "Offer",
      name: `${category.name} 보도자료 송출`,
      priceSpecification: {
        "@type": "UnitPriceSpecification",
        priceCurrency: "KRW",
        unitText: "1건",
        minPrice: category.priceMin,
        maxPrice: category.priceMax,
        valueAddedTaxIncluded: false,
      },
    }));
  }

  return productPricingItems(product.slug).flatMap((row) => {
    const price = displayPrice(row);
    if (price.kind !== "order" || row.amountKrw == null) return [];
    return [{
      "@type": "Offer",
      name: row.name,
      priceSpecification: {
        "@type": "UnitPriceSpecification",
        priceCurrency: "KRW",
        ...(price.from ? { minPrice: price.amount } : { price: price.amount }),
        ...(price.unit ? { unitText: price.unit } : {}),
        ...(minPieces(row) > 1 ? { eligibleQuantity: { "@type": "QuantitativeValue", minValue: minPieces(row), unitText: price.unit } } : {}),
        valueAddedTaxIncluded: false,
      },
    }];
  });
}

export function storeServiceLd(product: StoreProduct): Json {
  const url = absoluteUrl(`/store/${product.id}/`);
  const offers = product.options.flatMap((option) => {
    const price = displayPrice(option);
    if (price.kind !== "order" || option.amountKrw == null) return [];
    return [{
      "@type": "Offer",
      name: option.name,
      url,
      priceSpecification: {
        "@type": "UnitPriceSpecification",
        priceCurrency: "KRW",
        ...(price.from ? { minPrice: price.amount } : { price: price.amount }),
        ...(price.unit ? { unitText: price.unit } : {}),
        ...(minPieces(option) > 1 ? { eligibleQuantity: { "@type": "QuantitativeValue", minValue: minPieces(option) } } : {}),
        valueAddedTaxIncluded: false,
      },
    }];
  });
  return {
    "@context": "https://schema.org",
    "@type": "Service",
    "@id": url + "#service",
    url,
    name: product.title,
    serviceType: product.group.title,
    description: product.summary ?? product.title,
    provider: { "@type": "Organization", "@id": ORG_ID, name: COMPANY.serviceName },
    ...(offers.length ? { offers } : {}),
  };
}

export function serviceLd(product: Product): Json {
  const offers = serviceOffers(product);
  const from = parseKrw(product.detail.fromPrice);

  return {
    "@context": "https://schema.org",
    "@type": "Service",
    "@id": absoluteUrl(`/services/${product.slug}/#service`),
    name: product.name,
    serviceType: product.detail.headline,
    description: product.detail.subhead,
    url: absoluteUrl(`/services/${product.slug}/`),
    provider: { "@id": `${SITE_URL}/#organization` },
    areaServed: { "@type": "Country", name: "대한민국" },
    ...(offers.length > 0
      ? { offers }
      : from != null
        ? {
            offers: {
              "@type": "Offer",
              priceCurrency: "KRW",
              price: from,
              availability: "https://schema.org/InStock",
            },
          }
        : {}),
  };
}
