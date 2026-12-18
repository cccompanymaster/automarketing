"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { AdPixels } from "./AdPixels";
import { WebVitals } from "./WebVitals";
import { TrafficCounter } from "./TrafficCounter";
import { VisitorAnalytics } from "./VisitorAnalytics";

export function PublicMeasurements() {
  const path = usePathname();
  useEffect(() => { window.dispatchEvent(new Event("cc-route")); }, [path]);
  if (/^\/(?:auth|admin|mypage)(?:\/|$)/.test(path)) return null;
  return <><TrafficCounter /><VisitorAnalytics /><WebVitals /><AdPixels /></>;
}
