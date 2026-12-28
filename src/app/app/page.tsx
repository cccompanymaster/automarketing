import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd } from "@/components/JsonLd";
import { breadcrumbLd } from "@/lib/seo";
import { SiteLogo } from "@/components/SiteLogo";
import { InstallShare } from "@/components/InstallShare";
import { APK, INSTALL_URL, PLAY_LIVE, PLAY_URL } from "@/lib/arkInstall";
import { JoinFromInvite } from "./JoinFromInvite";

export const metadata: Metadata = {
  title: "안드로이드 앱 설치",
  description: "마케팅방주 공식 안드로이드 앱으로 가게 홍보 비용을 계산하고 마케팅 칼럼과 상품을 확인하세요.",
  alternates: { canonical: INSTALL_URL },
  openGraph: { title: "마케팅방주 공식 앱 설치", url: INSTALL_URL,
    description: "우리 가게 손익 계산, 홍보 계획, 마케팅 칼럼을 한곳에서." },
};

export default function AppInstallPage() {
  return <main className="min-h-screen bg-[#f1f7f4] px-4 pb-28 text-slate-900">
    <JsonLd data={breadcrumbLd([
      { name: "마케팅방주", path: "/" },
      { name: "안드로이드 앱 설치", path: "/app/" },
    ])} />
    <div className="mx-auto max-w-xl">
      <header className="flex items-center justify-between py-5">
        <Link href="/"><SiteLogo className="h-6 w-auto" /></Link>
        <Link href="/pricing/" className="px-1 py-3 text-sm font-semibold text-emerald-900">웹에서 이용하기 →</Link>
      </header>
      <section className="rounded-[28px] bg-[#073d35] p-6 text-white sm:p-9">
        <span className="text-sm font-bold text-emerald-200">마케팅방주 · Android 8 이상</span>
        <h1 className="mt-4 break-keep text-[30px] font-extrabold leading-[1.25] tracking-tight sm:text-4xl">우리 가게 마케팅을<br />휴대폰 한곳에서</h1>
        <p className="mt-4 break-keep text-[15px] leading-6 text-emerald-50">가입 없이 손익을 계산하고, 홍보 계획을 세우고, 다시 읽을 칼럼을 저장해 보세요.</p>
        <a className="mt-6 flex min-h-14 items-center justify-center rounded-2xl bg-[#99f6ce] px-3 text-center font-bold text-emerald-950 hover:bg-emerald-100"
          href={PLAY_LIVE ? PLAY_URL : APK.file} download={PLAY_LIVE ? undefined : true}>
          {PLAY_LIVE ? "Google Play에서 설치" : "안드로이드 APK 다운로드 ↓"}
        </a>
        <p className="mt-3 text-center text-xs leading-5 text-emerald-100">{PLAY_LIVE ? "Google Play에서 설치를 완료해 주세요." : "공식 직접 배포 · v" + APK.version + " · 다운로드 후 파일을 열어 설치하세요."}</p>
      </section>
      <section className="mt-4 rounded-3xl bg-white p-6">
        <JoinFromInvite />
        <p className="mt-3 break-keep text-sm leading-6 text-slate-600">앱 로그인은 이메일 계정으로 가능합니다. 보유 캐시로 주문을 확정하면 실제 접수와 차감이 이뤄집니다. 현재 앱에서 신규 충전은 지원하지 않습니다.</p>
        {!PLAY_LIVE && <details className="mt-4 border-t border-slate-100 pt-1">
          <summary className="cursor-pointer py-3 text-sm font-bold">설치가 안 되거나 파일을 확인하려면</summary>
          <div className="space-y-3 break-keep text-sm leading-6 text-slate-600">
            <p>안드로이드 휴대폰의 Chrome에서 이 페이지를 열어 주세요. 카카오톡 안에서 다운로드가 안 되면 오른쪽 위 메뉴에서 외부 브라우저로 열어 주세요.</p>
            <p>다운로드한 파일을 열고 설치를 선택하세요. 출처 허용이 필요한 경우 공식 도메인과 파일을 확인하고 해당 브라우저에만 일시 허용한 뒤 설치 후 해제하세요. 보안 경고가 계속되면 설치를 중단하고 웹을 이용하세요.</p>
            <p>기존 앱과 서명이 다르다는 오류가 뜨면 앱을 삭제하지 마세요. 기기에 저장된 계획과 기록이 사라질 수 있습니다.</p>
            <p>파일명 · {APK.file.split("/").pop()}</p>
            <p>SHA-256 <code className="mt-1 block break-all rounded-lg bg-slate-50 p-2 text-xs">{APK.sha256}</code></p>
          </div>
        </details>}
      </section>
      <section className="mt-4 rounded-3xl bg-white p-6">
        <h2 className="text-lg font-bold">다른 사장님께 알려주기</h2>
        <InstallShare />
      </section>
      <footer className="flex flex-wrap gap-x-5 py-5 text-sm text-slate-600">
        <Link href="/privacy/" className="py-3">개인정보처리방침</Link><Link href="/terms/" className="py-3">이용약관</Link>
      </footer>
    </div>
  </main>;
}
