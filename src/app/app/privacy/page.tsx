import type { Metadata } from "next";
import { AdConsent } from "@/components/AdConsent";
import { LegalPage } from "@/components/LegalPage";
import { PRIVACY } from "@/lib/legal";

// Opened from the Android app: same text as /privacy/, no menu leading to orders or charging.
export const metadata: Metadata = { title: "개인정보처리방침", robots: { index: false, follow: false } };

export default function AppPrivacyPage() {
  return <><LegalPage doc={PRIVACY} bare /><AdConsent /></>;
}
