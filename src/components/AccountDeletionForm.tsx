"use client";

// 회원 탈퇴 신청: lands in the admin's inquiry list (submit_inquiry) with a
// receipt number. Signing in is optional; the request carries the member id
// when there is a session. Never asks for a password or bank account here.

import { useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { COMPANY } from "@/lib/company";
import { DELETION_TOPIC, InquiryError, canSubmitInquiry, inquiryMailto, submitInquiry, type InquiryInput } from "@/lib/inquiry";

const FIELD =
  "mt-1.5 w-full rounded-xl border border-slate-200 px-4 py-3 text-base outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100";

export function AccountDeletionForm() {
  const { user } = useAuth();
  const [name, setName] = useState("");
  const [account, setAccount] = useState<string | null>(null);
  const [contact, setContact] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const accountValue = account ?? user?.email ?? "";

  const input = (): InquiryInput => ({
    name: name.trim(),
    contact: contact.trim(),
    topic: DELETION_TOPIC,
    message: [`회원 탈퇴(계정·개인정보 삭제)를 신청합니다.`, `가입 계정: ${accountValue.trim()}`, note.trim()].filter(Boolean).join("\n"),
  });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!name.trim() || accountValue.trim().length < 2 || contact.trim().length < 4) {
      setFailure("이름, 가입한 계정, 연락처를 모두 적어 주세요.");
      return;
    }
    setBusy(true);
    setFailure(null);
    try {
      if (!canSubmitInquiry) throw new InquiryError("사이트에서 바로 접수할 수 없어요. 아래 방법으로 신청해 주세요.");
      const res = await submitInquiry(input());
      if (res.via !== "server") throw new InquiryError("접수됐는지 확인할 수 없어요. 아래 방법으로 한 번 더 알려 주세요.");
      setCode(res.code);
    } catch (err) {
      setFailure(err instanceof InquiryError ? err.message : "접수에 실패했어요. 잠시 후 다시 시도해 주세요.");
    } finally {
      setBusy(false);
    }
  };

  if (code)
    return (
      <section role="status" className="mt-8 rounded-2xl bg-emerald-50 p-6 ring-1 ring-emerald-100">
        <h2 className="text-lg font-bold text-slate-900">탈퇴 신청이 접수됐어요</h2>
        <p className="mt-2 text-sm text-slate-700">
          접수번호 <b className="num text-base text-slate-900">{code}</b>
        </p>
        <p className="mt-2 break-keep text-sm leading-relaxed text-slate-600">
          담당자가 확인한 뒤 남겨 주신 연락처로 처리 과정을 알려 드릴게요. 마음이 바뀌면 그때 말씀해 주셔도 돼요.
        </p>
      </section>
    );

  return (
    <form onSubmit={submit} data-clarity-mask="true" className="mt-8 rounded-2xl border border-slate-200 p-5 sm:p-6">
      <h2 className="text-lg font-bold text-slate-900">탈퇴 신청서</h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <label className="block text-sm font-medium text-slate-700">
          이름 *
          <input type="text" autoComplete="name" required maxLength={40} value={name} onChange={(e) => setName(e.target.value)} className={FIELD} />
        </label>
        <label className="block text-sm font-medium text-slate-700">
          결과를 받을 연락처 *
          <input
            type="text"
            autoComplete="tel"
            required
            maxLength={60}
            value={contact}
            onChange={(e) => setContact(e.target.value)}
            placeholder="휴대전화번호 또는 이메일"
            className={FIELD}
          />
        </label>
      </div>
      <label className="mt-4 block text-sm font-medium text-slate-700">
        가입한 계정 *
        <input
          type="text"
          required
          maxLength={200}
          value={accountValue}
          onChange={(e) => setAccount(e.target.value)}
          placeholder="가입한 이메일 주소"
          className={FIELD}
        />
        <span className="mt-1.5 block break-keep text-xs font-normal text-slate-500">
          카카오·네이버로 가입했다면 그 계정의 이메일이나 휴대전화번호를 적어 주세요.
        </span>
      </label>
      <label className="mt-4 block text-sm font-medium text-slate-700">
        남기실 말씀 (선택)
        <textarea
          rows={3}
          maxLength={1000}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="비밀번호나 계좌번호는 적지 마세요. 환불 계좌는 담당자가 따로 여쭤봐요."
          className={FIELD}
        />
      </label>
      {failure && (
        <div role="alert" className="mt-4 rounded-xl bg-rose-50 p-3 text-sm text-rose-800 ring-1 ring-rose-100">
          <p className="font-semibold">{failure}</p>
          <p className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs font-semibold">
            <a href={inquiryMailto(input())} className="underline underline-offset-2">이메일로 신청</a>
            <a href={COMPANY.kakaoChatUrl} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">카카오톡 상담</a>
            <a href={`tel:${COMPANY.phone}`} className="underline underline-offset-2">전화 {COMPANY.phone}</a>
          </p>
        </div>
      )}
      <button
        type="submit"
        disabled={busy}
        className="mt-5 w-full rounded-xl bg-slate-900 py-3.5 text-sm font-semibold text-white transition hover:bg-slate-700 disabled:opacity-60"
      >
        {busy ? "접수하는 중…" : "탈퇴 신청하기"}
      </button>
      <p className="mt-3 break-keep text-xs leading-relaxed text-slate-500">
        적어 주신 내용은 본인 확인과 탈퇴 처리에만 써요. 신청해도 바로 삭제되지 않고, 담당자가 확인한 뒤 진행해요.
      </p>
    </form>
  );
}
