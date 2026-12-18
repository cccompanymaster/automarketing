// Direct GA4 and optional Clarity.
import Script from "next/script";
import { ExperienceConsent } from "./ExperienceConsent";
import { GA4_ID } from "@/lib/trackingIds";

export function VisitorAnalytics() {
  return (
    <>
      {GA4_ID && (
        <>
          <Script
            id="ga4-src"
            src={`https://www.googletagmanager.com/gtag/js?id=${GA4_ID}`}
            strategy="afterInteractive"
          />
          <Script id="ga4-init" strategy="afterInteractive">
            {`window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());
gtag('config', '${GA4_ID}');`}
          </Script>
        </>
      )}
      <ExperienceConsent />
    </>
  );
}
