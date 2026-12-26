"use client";

import { useState } from "react";
import { inviteContent } from "@/lib/arkInstall";

export function InstallShare({ code }: { code?: string }) {
  const [notice, setNotice] = useState("");
  const [manual, setManual] = useState("");
  const share = inviteContent(code);
  async function copy(value: string) {
    setManual("");
    try {
      await navigator.clipboard.writeText(value);
      setNotice("복사했어요. 카톡이나 문자에 붙여 넣어 주세요.");
    } catch {
      setManual(value);
      setNotice("아래 내용을 길게 눌러 복사해 주세요.");
    }
  }
  async function send() {
    setNotice("");
    if (navigator.share) {
      try {
        await navigator.share({ title: "마케팅방주", text: share.text, url: share.url });
        return;
      } catch (e) {
        if (e instanceof Error && e.name === "AbortError") return;
      }
    }
    await copy(share.message);
  }
  return <div className="mt-4">
    <div className="flex flex-wrap gap-2 text-sm font-semibold">
      <button type="button" onClick={send} className="min-h-12 grow rounded-xl bg-emerald-900 px-4 text-white hover:bg-emerald-800">
        {code ? "추천코드와 설치 링크 공유" : "설치 링크 공유"}
      </button>
      <button type="button" onClick={() => copy(share.message)} className="min-h-12 grow rounded-xl border border-emerald-800/20 bg-white px-4 text-emerald-950">문구와 링크 복사</button>
      <button type="button" onClick={() => copy(share.url)} className="min-h-12 grow rounded-xl border border-emerald-800/20 bg-white px-4 text-emerald-950">링크만 복사</button>
    </div>
    <p role="status" className="mt-2 text-sm text-emerald-900">{notice}</p>
    {manual && <textarea readOnly aria-label="복사할 내용" onFocus={(event) => event.target.select()} rows={5} className="w-full rounded-lg border p-3 text-sm" value={manual} />}
  </div>;
}
