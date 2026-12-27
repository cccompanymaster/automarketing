import type { Metadata } from "next";
import { LegalPage } from "@/components/LegalPage";
import { TERMS } from "@/lib/legal";

// Opened from the Android app: same text as /terms/, no menu leading to orders or charging.
export const metadata: Metadata = { title: "이용약관", robots: { index: false, follow: false } };

export default function AppTermsPage() {
  return <LegalPage doc={TERMS} bare />;
}
