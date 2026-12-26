"use client";

import { useEffect, useState } from "react";
import { myInvite } from "@/lib/referrals";
import { InstallShare } from "./InstallShare";

export function InvitePanel() {
  const [invite, setInvite] = useState<Awaited<ReturnType<typeof myInvite>>>(null);
  useEffect(() => {
    let active = true;
    void myInvite().then(result => { if (active) setInvite(result); });
    return () => { active = false; };
  }, []);
  return <section className="mt-6 rounded-2xl border border-emerald-100 bg-emerald-50 p-5">
    <h2 className="font-bold text-emerald-950">{invite ? "친구 초대하고 1,000P씩 받기" : "마케팅방주 앱 설치"}</h2>
    {invite ? <>
      <p className="mt-3 break-words text-xl font-bold tracking-wide text-emerald-900">{invite.code}</p>
      <p className="mt-1 text-sm text-emerald-900">초대로 가입한 친구 {invite.joins.toLocaleString("ko-KR")}명</p>
      <p className="mt-3 break-keep text-sm leading-6 text-slate-700">이 코드로 신규 가입을 완료하면 두 분께 1,000P씩 드려요. 친구가 처음 접수한 주문이 완료되면 그 주문에서 유상 캐시로 쓴 금액의 10%를 내가 더 받아요.</p>
      <details className="mt-2 text-sm leading-6 text-slate-700">
        <summary className="cursor-pointer py-2 font-bold">적립과 사용 조건</summary>
        <p>1P는 보너스 1캐시이며 지급일 기준 6개월간 사용할 수 있어요. 내 캐시 내역에서 만료일을 확인하세요. 보너스 사용액과 부가세는 계산에서 제외하고 1P 미만은 버려요. 첫 주문이 취소되면 주문 보상은 지급되지 않으며, 완료 뒤 취소 시 남은 해당 보너스가 회수됩니다.</p>
      </details>
    </> : <a href="/app/" className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-emerald-900">안드로이드 설치 안내 보기 →</a>}
    <InstallShare code={invite?.code} />
  </section>;
}
