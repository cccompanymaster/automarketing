import type { Metadata } from "next";
import { AccountDeletionGuide } from "@/components/AccountDeletionGuide";

// Opened from the Android app: same as /account-deletion/, no menu leading to orders or charging.
export const metadata: Metadata = { title: "회원 탈퇴 신청", robots: { index: false, follow: false } };

export default function AppAccountDeletionPage() {
  return <AccountDeletionGuide bare />;
}
