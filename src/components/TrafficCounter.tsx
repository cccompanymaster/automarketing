"use client";
import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { entryChannel, publicSection } from "@/lib/siteTraffic";

export function TrafficCounter() {
  const path = usePathname();
  const previous = useRef<string | null>(null);
  const channel = useRef<ReturnType<typeof entryChannel> | null>(null);
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || window.location.origin !== "https://selfmarketing.ai.kr") return;
    if (navigator.doNotTrack === "1" || (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl) return;
    if (path === previous.current) return;
    previous.current = path;
    const section = publicSection(path);
    if (!section) return;
    channel.current ??= entryChannel(window.location.href, document.referrer);
    void fetch("/site-metrics/view?" + new URLSearchParams({ section, channel: channel.current }), {
      method: "POST", referrerPolicy: "no-referrer", credentials: "omit", redirect: "error", keepalive: true,
    }).catch(() => {});
  }, [path]);
  return null;
}
