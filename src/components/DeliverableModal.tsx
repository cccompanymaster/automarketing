"use client";

import { useRef } from "react";
import { useModal } from "@/components/useModal";
import type { Deliverable } from "@/lib/deliverables";

export function DeliverableModal({
  deliverable,
  onClose,
}: {
  deliverable: Deliverable | null;
  onClose: () => void;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  useModal(panelRef, Boolean(deliverable), onClose);

  if (!deliverable) return null;
  const d = deliverable;
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="산출물 보기"
      onClick={onClose}
    >
      <div
        ref={panelRef}
        className="flex max-h-[90vh] w-full max-w-lg flex-col rounded-t-2xl bg-white shadow-xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 p-5">
          <div className="min-w-0">
            <h2 className="mt-2 text-lg font-bold text-slate-900">{d.title}</h2>
            <p className="mt-0.5 text-xs text-slate-400">
              {new Date(d.createdAt).toLocaleString("ko-KR", {
                year: "numeric",
                month: "2-digit",
                day: "2-digit",
                hour: "2-digit",
                minute: "2-digit",
              })}{" "}
              업로드
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="rounded-full p-2 text-slate-400 transition hover:bg-slate-100"
          >
            ✕
          </button>
        </div>

        {/* Content */}
        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          <div className="whitespace-pre-wrap rounded-xl bg-slate-50 p-4 text-sm leading-relaxed text-slate-800">
            {d.content.split(/(https?:\/\/[^\s<>"']+)/g).map((part, index) =>
              /^https?:\/\//.test(part)
                ? <a key={index} href={part} target="_blank" rel="noopener noreferrer" className="break-all text-emerald-700 underline">{part}</a>
                : part
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
