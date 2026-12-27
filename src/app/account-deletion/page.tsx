import type { Metadata } from "next";
import { AccountDeletionGuide } from "@/components/AccountDeletionGuide";

// Public on purpose: Google Play requires a deletion request page that works
// without signing in or installing the app, naming the app and its developer.
export const metadata: Metadata = {
  title: "회원 탈퇴 신청",
  description: "마케팅방주 웹사이트와 안드로이드 앱의 회원 계정·개인정보 삭제를 신청하는 방법, 삭제되는 정보와 보관 기간을 안내합니다.",
  alternates: { canonical: "/account-deletion/" },
  // Reached from 내 정보, the privacy policy, the app and its store listing; not a search landing page.
  robots: { index: false, follow: true },
};

export default function AccountDeletionPage() {
  return <AccountDeletionGuide />;
}
