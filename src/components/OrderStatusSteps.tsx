"use client";

// Customer-facing order status: 접수 → 제작중 → 완료 steps, what the status
// means, and a "변경 요청" link while the order hasn't started (canRequestChange).

import { COMPANY } from "@/lib/company";
import { ORDER_STATUS_HINT, ORDER_STATUS_LABEL, ORDER_STEPS, canRequestChange, type Order } from "@/lib/orders";

export function OrderStatusSteps({ order, compact = false }: { order: Pick<Order, "status" | "productName">; compact?: boolean }) {
  const canceled = order.status === "canceled";
  const at = ORDER_STEPS.indexOf(order.status);

  return (
    <div className={compact ? "mt-2" : "mt-3"}>
      {canceled ? (
        <p className="text-xs font-semibold text-slate-400">취소됨</p>
      ) : (
        <ol className="flex items-center gap-1" aria-label={`주문 상태: ${ORDER_STATUS_LABEL[order.status]}`}>
          {ORDER_STEPS.map((st, i) => {
            const reached = i <= at;
            return (
              <li key={st} className="flex flex-1 items-center gap-1">
                <span
                  className={`flex h-6 shrink-0 items-center rounded-full px-2 text-[11px] font-bold ${
                    i === at ? "bg-emerald-600 text-white" : reached ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-400"
                  }`}
                  aria-current={i === at ? "step" : undefined}
                >
                  {ORDER_STATUS_LABEL[st]}
                </span>
                {i < ORDER_STEPS.length - 1 && <span aria-hidden="true" className={`h-0.5 flex-1 rounded ${i < at ? "bg-emerald-300" : "bg-slate-200"}`} />}
              </li>
            );
          })}
        </ol>
      )}
      <p className="mt-1.5 text-xs leading-relaxed text-slate-500">{ORDER_STATUS_HINT[order.status]}</p>
      {canRequestChange(order) && (
        <a
          href={COMPANY.kakaoChatUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-1.5 inline-flex min-h-9 items-center rounded-lg bg-[#FEE500] px-3 text-xs font-bold text-slate-900 hover:brightness-95"
        >
          주문 내용 변경 요청 →
        </a>
      )}
    </div>
  );
}
