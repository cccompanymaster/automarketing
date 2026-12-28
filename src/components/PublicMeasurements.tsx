"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { syncKarrot } from "@/lib/karrotPixel";
import { AdConsent } from "./AdConsent";
import { AdPixels } from "./AdPixels";
import { WebVitals } from "./WebVitals";
import { TrafficCounter } from "./TrafficCounter";
import { VisitorAnalytics } from "./VisitorAnalytics";

export function PublicMeasurements() {
  const path = usePathname();
  useEffect(() => {
    window.dispatchEvent(new Event("cc-route"));
    syncKarrot();
  }, [path]);
  if (/^\/(?:auth|admin|mypage)(?:\/|$)/.test(path)) return null;
  return <>
    <TrafficCounter /><VisitorAnalytics /><WebVitals /><AdPixels />
    {!/^\/(?:app\/privacy|privacy|terms|delivery|account-deletion)(?:\/|$)/.test(path) && <AdConsent prompt />}
  </>;
}
