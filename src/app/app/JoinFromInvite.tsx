"use client";

import { useEffect, useState } from "react";
import { inviteContent, inviteFromHash } from "@/lib/arkInstall";
import { referralAvailable } from "@/lib/referrals";

export function JoinFromInvite() {
  const [state, setState] = useState<{ code: string; valid: boolean } | null>(null);
  useEffect(() => {
    let active = true;
    async function read() {
      const code = inviteFromHash();
      const valid = !!code && await referralAvailable(code);
      if (active && code === inviteFromHash()) setState({ code, valid });
    }
    void read();
    window.addEventListener("hashchange", read);
    return () => { active = false; window.removeEventListener("hashchange", read); };
  }, []);
  if (state?.valid) return <div className="rounded-xl bg-emerald-50 p-4">
    <h2 className="text-lg font-extrabold text-emerald-950">가입하면 두 분 모두 1,000P</h2>
    <p className="mt-2 text-sm leading-6 text-emerald-950">추천코드 <strong>{state.code}</strong>로 먼저 가입한 뒤 앱에서 로그인하세요. 첫 주문 완료 시 추천인에게 유상 캐시 사용액의 10%가 더 적립됩니다.</p>
    <p className="mt-1 text-xs leading-5 text-emerald-900">1P = 보너스 1캐시 · 지급 후 6개월 사용 · 신규 가입 시 한 번</p>
    <a className="mt-3 block rounded-xl bg-emerald-900 p-3 text-center font-bold text-white" href={inviteContent(state.code).signup}>추천코드로 가입하기</a>
  </div>;
  return <>
    {state?.code && <p role="status" className="mb-2 text-sm text-amber-800">지금은 이 추천코드를 확인할 수 없어요. 일반 가입에는 추천 혜택이 적용되지 않습니다.</p>}
    <a className="inline-flex min-h-11 items-center font-bold text-emerald-800" href="/start/?signup=1" onClick={e=>{
      if (!state && inviteFromHash()) { e.preventDefault(); window.location.assign(inviteContent(inviteFromHash()).signup); }
    }}>처음이라면 이메일로 가입하기 →</a>
  </>;
}
