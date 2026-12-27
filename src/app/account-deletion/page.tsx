import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { AccountDeletionForm } from "@/components/AccountDeletionForm";
import { COMPANY } from "@/lib/company";

// Public on purpose: Google Play requires a deletion request page that works
// without signing in or installing the app, naming the app and its developer.
export const metadata: Metadata = {
  title: "회원 탈퇴 신청",
  description: "마케팅방주 웹사이트와 안드로이드 앱의 회원 계정·개인정보 삭제를 신청하는 방법, 삭제되는 정보와 보관 기간을 안내합니다.",
  alternates: { canonical: "/account-deletion/" },
  // Reached from 내 정보, the privacy policy, the app and its store listing; not a search landing page.
  robots: { index: false, follow: true },
};

const REMOVED = [
  "로그인 정보(이메일, 비밀번호, 카카오·네이버 연결)",
  "이름, 휴대전화번호, 성별·연령대 등 내 정보와 마케팅 수신 동의",
  "주문서에 적은 요청 내용, 올린 원고·사진 파일, 받은 결과물",
  "보너스로 받은 캐시와 추천코드",
];
const KEPT: [string, string][] = [
  ["주문·충전·결제·환불 기록 (상품, 금액, 날짜, 결제·입금자명)", "5년 · 전자상거래법"],
  ["현금영수증·세금계산서 발행 정보", "5년 · 국세기본법, 부가가치세법"],
  ["문의·소비자 불만·분쟁 처리 기록", "3년 · 전자상거래법"],
];

export default function AccountDeletionPage() {
  return (
    <>
      <SiteHeader />
      <main className="flex-1">
        <div className="mx-auto max-w-3xl px-5 py-14">
          <h1 className="pr-28 text-2xl font-bold text-slate-900 lg:pr-0">회원 탈퇴 신청</h1>
          <p className="mt-3 break-keep text-sm leading-relaxed text-slate-600">
            마케팅방주 웹사이트와 안드로이드 앱(제공: {COMPANY.companyName})은 같은 회원 계정을 써요. 여기서 신청하면 두 곳의 계정과
            개인정보가 함께 삭제돼요. 로그인하지 않아도 신청할 수 있어요.
          </p>

          <div className="mt-8 grid gap-4 sm:grid-cols-2">
            <section className="rounded-2xl border border-slate-200 p-5">
              <h2 className="font-bold text-slate-900">탈퇴하면 삭제하는 정보</h2>
              <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-slate-600">
                {REMOVED.map((t) => (
                  <li key={t} className="break-keep">{t}</li>
                ))}
              </ul>
            </section>
            <section className="rounded-2xl border border-slate-200 p-5">
              <h2 className="font-bold text-slate-900">법에 따라 보관하는 정보</h2>
              <dl className="mt-3 space-y-2.5 text-sm leading-relaxed">
                {KEPT.map(([what, how]) => (
                  <div key={what}>
                    <dt className="break-keep text-slate-600">{what}</dt>
                    <dd className="font-semibold text-slate-900">{how}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-3 break-keep text-xs leading-relaxed text-slate-500">
                다른 용도로는 쓰지 않고, 기간이 지나면 지워요. 탈퇴 신청서에 적은 이름과 연락처는 결과를 알려 드리는 데만 쓰고, 탈퇴 처리 30일 뒤에 지워요.
              </p>
            </section>
          </div>

          <section className="mt-8">
            <h2 className="text-lg font-bold text-slate-900">신청하면 이렇게 진행돼요</h2>
            <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-sm leading-relaxed text-slate-600">
              <li className="break-keep">아래에 가입한 이메일이나 휴대전화번호를 적어 신청해 주세요.</li>
              <li className="break-keep">담당자가 본인인지 확인하고, 진행 중인 주문과 남은 캐시를 안내해 드려요.</li>
              <li className="break-keep">
                남은 유상 캐시는 <Link href="/terms/" className="font-semibold text-emerald-700 underline underline-offset-2">이용약관</Link>
                에 따라 환불하고 계정을 삭제한 뒤 결과를 알려 드려요.
              </li>
            </ol>
          </section>

          <AccountDeletionForm />

          <p className="mt-6 break-keep text-sm leading-relaxed text-slate-500">
            앱 1.1.0부터는 설정 → 회원 탈퇴에서도 신청할 수 있어요. 앱을 지우는 것만으로는 계정이 삭제되지 않아요. 휴대전화에만 저장된 할 일과
            광고비 기록은 앱을 지우면 함께 사라져요. 자세한 내용은{" "}
            <Link href="/privacy/" className="font-semibold text-emerald-700 underline underline-offset-2">개인정보처리방침</Link>에서 볼 수 있어요.
          </p>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
