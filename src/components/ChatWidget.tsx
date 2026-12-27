"use client";
import { usePathname } from "next/navigation";

// Floating consultation chat (guests and members). Typed questions are first
// matched against the consultation FAQ (lib/chatFaq — works with no backend);
// anything it can't answer goes to the AI (Edge Function `chatbot`) when that
// is configured, otherwise to close questions + "상담원 연결" (카카오톡 1:1).

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { COMPANY } from "@/lib/company";
import { askChatbot, type ChatMessage } from "@/lib/chatbot";
import { CHAT_FAQS, CHAT_FAQ_CATEGORIES, matchChatFaq, type ChatFaq, type ChatFaqCategory } from "@/lib/chatFaq";
import { track } from "@/lib/analytics";
import { logChatMiss } from "@/lib/chatMisses";

type Msg = ChatMessage & { link?: ChatFaq["link"]; choices?: ChatFaq[]; categories?: boolean };

const GREETING: Msg = {
  role: "assistant",
  content: "안녕하세요, 마케팅방주 상담이에요. 궁금한 점을 입력하거나 아래에서 골라 주세요. 사람이 필요하면 언제든 [상담원 연결]을 눌러 주세요.",
  categories: true,
};

function HandoffLink({ className = "" }: { className?: string }) {
  return (
    <a
      href={COMPANY.kakaoChatUrl}
      target="_blank"
      rel="noopener noreferrer"
      className={`inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl bg-[#FEE500] px-4 text-sm font-bold text-slate-900 transition hover:brightness-95 ${className}`}
    >
      💬 상담원 연결
    </a>
  );
}

const answerOf = (f: ChatFaq, related: ChatFaq[] = []): Msg => ({
  role: "assistant",
  content: f.a,
  link: f.link,
  choices: related.length ? related : undefined,
});

export function ChatWidget() {
  const path = usePathname();
  // Off on the install page and on every page the Android app opens: its links lead to
  // charging, which Google Play doesn't let the app link to.
  return /^\/(app|auth\/callback)(\/|$)/.test(path) ? null : <ChatPanel />;
}

function ChatPanel() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Msg[]>([GREETING]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [messages, busy]);

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  const pickCategory = (cat: ChatFaqCategory) => {
    const c = CHAT_FAQ_CATEGORIES.find((x) => x.key === cat)!;
    track("select_item", { item_list_name: "chat_faq_category", item_id: cat });
    setMessages((m) => [
      ...m,
      { role: "user", content: `${c.icon} ${c.label}` },
      { role: "assistant", content: `${c.label} 관련해 자주 묻는 질문이에요.`, choices: CHAT_FAQS.filter((f) => f.cat === cat) },
    ]);
  };

  const pickFaq = (f: ChatFaq) => {
    track("select_item", { item_list_name: "chat_faq", item_id: f.id });
    setMessages((m) => [...m, { role: "user", content: f.q }, answerOf(f)]);
  };

  const send = async (text: string) => {
    const q = text.trim();
    if (!q || busy) return;
    const next: Msg[] = [...messages, { role: "user", content: q.slice(0, 1000) }];
    setMessages(next);
    setInput("");

    const { best, related } = matchChatFaq(q);
    if (best) {
      track("select_item", { item_list_name: "chat_faq_typed", item_id: best.id });
      setMessages([...next, answerOf(best, related)]);
      return;
    }

    setBusy(true);
    const result = await askChatbot(
      next.filter((m) => m !== GREETING && !m.categories && !m.choices).map(({ role, content }) => ({ role, content })),
    );
    setBusy(false);
    if ("unavailable" in result) {
      track("select_item", { item_list_name: "chat_faq_miss", item_id: "none" });
      void logChatMiss(q, window.location.pathname);
      setMessages([
        ...next,
        related.length
          ? { role: "assistant", content: "딱 맞는 답을 찾지 못했어요. 혹시 아래 질문인가요? 아니라면 상담원이 바로 답해 드릴게요.", choices: related, handoff: true }
          : { role: "assistant", content: "그 질문은 아직 자동으로 답하기 어려워요. 상담원이 카카오톡으로 답해 드릴게요(평일 10~18시). 아래 주제에서 골라 보셔도 돼요.", handoff: true, categories: true },
      ]);
      return;
    }
    setMessages([...next, { role: "assistant", content: result.reply, handoff: result.handoff }]);
  };

  return (
    <>
      {/* Launcher — low on the page; lifts above the sticky order bar when one shows (has-order-bar) */}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={open ? "상담 창 닫기" : "상담 챗봇 열기"}
        className="chat-fab fixed bottom-[calc(env(safe-area-inset-bottom)+1rem)] right-4 z-40 flex h-12 w-12 items-center justify-center gap-2 rounded-full bg-emerald-700 text-lg font-bold text-white shadow-xl transition hover:bg-emerald-800 sm:h-14 sm:w-auto sm:px-5 sm:text-base lg:bottom-6 lg:right-6"
      >
        <span aria-hidden="true">{open ? "✕" : "💬"}</span>
        <span className="hidden sm:inline">{open ? "닫기" : "상담하기"}</span>
      </button>

      {open && (
        <section
          role="dialog"
          aria-label="마케팅방주 상담"
          className="chat-panel fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+5rem)] z-40 flex max-h-[min(36rem,calc(100dvh-12rem))] flex-col overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-slate-200 sm:inset-x-auto sm:right-4 sm:w-[24rem] lg:bottom-24 lg:right-6"
        >
          <header className="flex items-center justify-between gap-3 bg-emerald-700 px-4 py-3 text-white">
            <div>
              <h2 className="text-base font-bold">마케팅방주 상담</h2>
              <p className="text-xs text-emerald-100">자주 묻는 질문은 바로 답하고, 나머지는 상담원이 이어받아요</p>
            </div>
            <HandoffLink className="shrink-0 px-3 text-xs" />
          </header>

          <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto bg-slate-50 p-4" aria-live="polite">
            {messages.map((m, i) => (
              <div key={i} className={m.role === "user" ? "flex justify-end" : "flex flex-col items-start gap-2"}>
                <p
                  className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-[15px] leading-relaxed ${
                    m.role === "user" ? "bg-emerald-600 text-white" : "bg-white text-slate-800 ring-1 ring-slate-100"
                  }`}
                >
                  {m.content}
                </p>
                {m.link && (
                  <Link
                    href={m.link.href}
                    onClick={() => setOpen(false)}
                    className="inline-flex min-h-10 items-center rounded-xl bg-emerald-600 px-4 text-sm font-bold text-white transition hover:bg-emerald-700"
                  >
                    {m.link.label} →
                  </Link>
                )}
                {m.choices && (
                  <div className="flex w-full flex-col gap-1.5">
                    {m.choices.map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => pickFaq(f)}
                        className="w-fit max-w-full rounded-xl bg-white px-3 py-2 text-left text-sm font-semibold text-emerald-800 ring-1 ring-emerald-200 transition hover:bg-emerald-50"
                      >
                        {f.q}
                      </button>
                    ))}
                  </div>
                )}
                {m.categories && (
                  <div className="flex flex-wrap gap-2">
                    {CHAT_FAQ_CATEGORIES.map((c) => (
                      <button
                        key={c.key}
                        type="button"
                        onClick={() => pickCategory(c.key)}
                        className="rounded-full bg-white px-3 py-2 text-sm font-semibold text-slate-700 ring-1 ring-slate-200 transition hover:bg-emerald-50 hover:ring-emerald-200"
                      >
                        <span aria-hidden="true">{c.icon}</span> {c.label}
                      </button>
                    ))}
                  </div>
                )}
                {m.role === "assistant" && m.handoff && <HandoffLink />}
              </div>
            ))}
            {busy && <p className="text-sm text-slate-400">답변을 준비하고 있어요…</p>}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void send(input);
            }}
            className="flex items-end gap-2 border-t border-slate-100 p-3"
          >
            <label htmlFor="chat-input" className="sr-only">
              질문 입력
            </label>
            <textarea
              id="chat-input"
              ref={inputRef}
              rows={1}
              value={input}
              maxLength={1000}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  void send(input);
                }
              }}
              placeholder="궁금한 점을 입력하세요"
              className="max-h-28 min-h-11 flex-1 resize-none rounded-xl border border-slate-200 px-3 py-2.5 text-base outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
            />
            <button
              type="submit"
              disabled={busy || !input.trim()}
              className="h-11 shrink-0 rounded-xl bg-emerald-600 px-4 text-sm font-bold text-white transition hover:bg-emerald-700 disabled:opacity-50"
            >
              보내기
            </button>
          </form>
          <p className="px-3 pb-2 text-center text-[11px] text-slate-400">
            자동 답변은 사이트 안내를 바탕으로 해요. 답하지 못한 질문은 개인정보를 가린 채 답변 개선에 쓰여요. 비밀번호·카드번호는 입력하지 마세요.
          </p>
        </section>
      )}
    </>
  );
}
