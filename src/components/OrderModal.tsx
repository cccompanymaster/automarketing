"use client";

// Order a pricing item with cash (1원 = 1캐시). Handles per-unit quantity,
// the product's order form (lib/orderForms — 원고 가이드, URL, 키워드…),
// shows balance, and blocks when the balance is insufficient.

import { useModal } from "@/components/useModal";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useWallet } from "@/components/WalletProvider";
import { useOrders } from "@/components/OrdersProvider";
import { formatCash, formatKrw, krwToCash, vatNotice } from "@/lib/cash";
import { displayPrice, packSize, quantityText, type PricingItem } from "@/lib/pricing";
import { track } from "@/lib/analytics";
import Link from "next/link";
import {
  NOTE_MAX,
  REQUEST_MAX,
  filesOf,
  formatRequest,
  orderFormFor,
  orderVariant,
  parseFiles,
  secretOf,
  validateForm,
  visibleFields,
  type FormField,
  type FormValues,
} from "@/lib/orderForms";
import { ORDER_FILE_ACCEPT, fileProblem, formatBytes, removeOrderFile, uploadOrderFile } from "@/lib/orderFiles";

const INPUT =
  "mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-base outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100";

const CHOICE =
  "flex min-h-10 cursor-pointer items-center rounded-lg border border-slate-200 px-3 py-2 text-sm leading-snug text-slate-700 has-[:checked]:border-emerald-500 has-[:checked]:bg-emerald-50 has-[:checked]:font-semibold has-[:checked]:text-emerald-800 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-emerald-400";

/** File picker: uploads right away and keeps the list (JSON) in the form value. */
function FilesInput({ id, value, onChange }: { id: string; value: string; onChange: (v: string) => void }) {
  const files = parseFiles(value);
  const [busy, setBusy] = useState(false);
  const pick = async (list: FileList | null) => {
    if (!list?.length) return;
    setBusy(true);
    const next = [...files];
    try {
      for (const file of Array.from(list)) {
        const problem = fileProblem(file, next.length);
        if (problem) {
          toast.error(problem);
          continue;
        }
        try {
          next.push(await uploadOrderFile(file));
          onChange(JSON.stringify(next));
        } catch (e) {
          toast.error(e instanceof Error ? e.message : "파일을 올리지 못했어요.");
        }
      }
    } finally {
      setBusy(false);
    }
  };
  const remove = (path: string) => {
    onChange(JSON.stringify(files.filter((f) => f.path !== path)));
    void removeOrderFile(path).catch(() => {});
  };
  return (
    <div className="mt-1.5">
      <label
        htmlFor={id}
        className={`flex min-h-11 cursor-pointer items-center justify-center rounded-xl border border-dashed border-slate-300 px-3 text-sm font-semibold text-slate-600 hover:border-emerald-400 hover:bg-emerald-50/40 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-emerald-400 ${busy ? "pointer-events-none opacity-60" : ""}`}
      >
        {busy ? "올리는 중…" : "📎 파일 선택 (여러 개 가능)"}
        <input
          id={id}
          type="file"
          multiple
          accept={ORDER_FILE_ACCEPT}
          className="sr-only"
          onChange={(e) => {
            void pick(e.target.files);
            e.target.value = "";
          }}
        />
      </label>
      {files.length > 0 && (
        <ul className="mt-2 space-y-1">
          {files.map((f) => (
            <li key={f.path} className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-1.5 text-xs text-slate-700">
              <span className="min-w-0 truncate">{f.name}</span>
              <span className="flex shrink-0 items-center gap-2 text-slate-400">
                {formatBytes(f.size)}
                <button type="button" onClick={() => remove(f.path)} aria-label={`${f.name} 빼기`} className="rounded px-1 text-slate-400 hover:text-rose-600">
                  ✕
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function FieldInput({ f, value, onChange }: { f: FormField; value: string; onChange: (v: string) => void }) {
  const id = `order-f-${f.key}`;
  const grouped = f.options?.some((o) => o.includes("|"));
  const checked = new Set(value ? value.split(", ") : []);
  return (
    <div>
      <label htmlFor={f.type === "radio" || f.type === "checkbox" ? undefined : id} className="block text-xs font-semibold text-slate-600">
        {f.label}
        {f.required && <span className="ml-0.5 text-rose-500">*</span>}
      </label>
      {f.type === "textarea" ? (
        <textarea id={id} rows={2} maxLength={500} value={value} onChange={(e) => onChange(e.target.value)} placeholder={f.placeholder} className={INPUT} />
      ) : f.type === "radio" ? (
        <div role="radiogroup" aria-label={f.label} className="mt-1.5 flex flex-wrap gap-1.5">
          {f.options!.map((o) => (
            <label key={o} className={CHOICE}>
              <input type="radio" name={id} value={o} checked={value === o} onChange={() => onChange(o)} className="sr-only" />
              {o}
            </label>
          ))}
        </div>
      ) : f.type === "checkbox" ? (
        <div role="group" aria-label={f.label} className="mt-1.5 flex flex-wrap gap-1.5">
          {f.options!.map((o) => (
            <label key={o} className={CHOICE}>
              <input
                type="checkbox"
                checked={checked.has(o)}
                onChange={(e) => {
                  const next = new Set(checked);
                  if (e.target.checked) next.add(o);
                  else next.delete(o);
                  onChange(f.options!.filter((x) => next.has(x)).join(", "));
                }}
                className="sr-only"
              />
              {checked.has(o) ? "✓ " : ""}
              {o}
            </label>
          ))}
        </div>
      ) : f.type === "select" ? (
        <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className={`${INPUT} bg-white`}>
          <option value="">선택해 주세요</option>
          {grouped
            ? Object.entries(
                f.options!.reduce<Record<string, string[]>>((acc, o) => {
                  const [g, v] = o.includes("|") ? o.split("|") : ["", o];
                  (acc[g] ??= []).push(v);
                  return acc;
                }, {}),
              ).map(([g, vs]) => (
                <optgroup key={g} label={g || "선택"}>
                  {vs.map((v) => (
                    <option key={`${g}|${v}`} value={g ? `${g}|${v}` : v}>
                      {v}
                    </option>
                  ))}
                </optgroup>
              ))
            : f.options!.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
        </select>
      ) : f.type === "files" ? (
        <FilesInput id={id} value={value} onChange={onChange} />
      ) : f.boxes ? (
        // Several one-line boxes kept in one value, one entry per line.
        Array.from({ length: f.boxes }, (_, i) => {
          const parts = Array.from({ length: f.boxes! }, (_, n) => value.split("\n")[n] ?? "");
          return (
            <input
              key={i}
              id={i === 0 ? id : `${id}-${i + 1}`}
              type="text"
              aria-label={`${f.label} ${i + 1}`}
              maxLength={300}
              value={parts[i]}
              onChange={(e) => onChange(parts.map((x, n) => (n === i ? e.target.value : x)).join("\n"))}
              placeholder={i === 0 ? f.placeholder : `${f.label} ${i + 1}`}
              className={INPUT}
            />
          );
        })
      ) : (
        <input
          id={id}
          type={f.type === "url" ? "url" : f.type === "secret" ? "password" : "text"}
          inputMode={f.type === "url" ? "url" : undefined}
          autoComplete={f.type === "secret" ? "off" : undefined}
          maxLength={f.type === "secret" ? 200 : 300}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={f.placeholder}
          className={INPUT}
        />
      )}
      {f.hint && <p className="mt-1 text-[11px] text-slate-400">{f.hint}</p>}
    </div>
  );
}

export interface OrderDraft {
  qty: number;
  request: string;
  /** Order-form answers, kept across a top-up. */
  form?: FormValues;
}

export function OrderModal({
  item,
  draft,
  onClose,
  onNeedCharge,
  onOrdered,
}: {
  item: PricingItem | null;
  /** Restores quantity/request when reopening after a top-up. */
  draft?: OrderDraft | null;
  onClose: () => void;
  /** Called with the missing cash (and the draft) when the balance can't cover the order. */
  onNeedCharge: (shortfallCash: number, draft: OrderDraft) => void;
  /** After the order is placed (e.g. to drop a saved draft). */
  onOrdered?: () => void;
}) {
  const { balance, loading, loadError, refresh: refreshWallet } = useWallet();
  const { placeOrder } = useOrders();
  const [qty, setQty] = useState(1);
  // Traffic items: number of days (multiples of the item's day step).
  const [days, setDays] = useState(7);
  const [request, setRequest] = useState("");
  const [form, setForm] = useState<FormValues>({});
  // Starting-price rows ("~"): the member confirms extra cost may follow.
  const [ackVariable, setAckVariable] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  // One key per opened order: a retry after a dropped connection or a double
  // tap reaches the server with the same key and is charged once.
  const orderKey = useRef<string>("");
  const panelRef = useRef<HTMLDivElement>(null);
  useModal(panelRef, Boolean(item), onClose);

  useEffect(() => {
    // Reset per-item state whenever a different item is opened.
    // Per-day items open at N/day for the first period; a carried-over total
    // (e.g. from the store page) is spread over that period.
    const plan = item?.daily;
    const perDayStep = item?.step ?? 1;
    const initialQty =
      plan && item
        ? Math.max(item.minQty ?? 1, draft?.qty ? Math.ceil(draft.qty / plan.dayStep / perDayStep) * perDayStep : 0)
        : (draft?.qty ?? item?.minQty ?? 1);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setQty(initialQty);
    setDays(plan?.dayStep ?? item?.spreadDays ?? 7);
    setRequest(draft?.request ?? "");
    setForm(draft?.form ?? {});
    setAckVariable(false);
    orderKey.current = typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : "";
    if (item) track("begin_checkout", { item_name: item.name, currency: "KRW", value: item.amountKrw });
  }, [item, draft]);

  if (!item || item.amountKrw == null) return null;

  const spec = orderFormFor(item.name);
  // Paid options (e.g. 인플루언서 카테고리 지정) switch to their own catalog row.
  const variant = orderVariant(item.name, item.amountKrw, spec, form);
  const hasUnit = Boolean(item.unit);
  const pack = packSize(item);
  const minQty = item.minQty ?? 1;
  const step = item.step ?? 1;
  // Clamp to the minimum and round up to the item's ordering step.
  const fitQty = (n: number) => Math.max(minQty, Math.ceil(n / step) * step);
  // Per-day items: qty is hits per day, total = per day × days.
  const plan = item.daily;
  const dayStep = plan?.dayStep ?? item.spreadDays ?? 1;
  const periodDays = Math.max(dayStep, Math.ceil(days / dayStep) * dayStep);
  const quantity = hasUnit ? fitQty(qty) * (plan ? periodDays : 1) : 1;
  const totalCash = krwToCash(variant.unitKrw * quantity);
  const enough = balance >= totalCash;
  const variable = displayPrice(item).from;
  const noteMax = spec?.note?.maxLength ?? NOTE_MAX;

  const handleOrder = async () => {
    // Guard against double taps: the RPC deducts cash, so a second call would
    // place (and charge) a second order.
    if (submittingRef.current) return;
    const base = formatRequest(spec, form, request);
    const total = quantityText(item.unit, quantity);
    const period = plan
      ? `[진행: 일 ${quantityText(item.unit, fitQty(qty))} × ${periodDays}일 = 총 ${total}]`
      : item.spreadDays
        ? `[진행: 총 ${total}을 ${periodDays}일 동안 나눠서]`
        : "";
    const requestText = [period, base].filter(Boolean).join("\n");
    const problem =
      (spec ? validateForm(spec, form, request) : null) ??
      (variable && !ackVariable ? "시작 금액 안내를 확인해 주세요." : null) ??
      (requestText.length > REQUEST_MAX ? `주문 내용이 너무 길어요. 요청사항을 ${(requestText.length - REQUEST_MAX).toLocaleString("ko-KR")}자 줄여 주세요.` : null);
    if (problem) {
      toast.error(problem);
      return;
    }
    submittingRef.current = true;
    setSubmitting(true);
    try {
      // One call: cash is deducted and the order (with the request note) is
      // recorded together, so a paid order can't go missing.
      const transactionId = await placeOrder({
        productName: variant.name,
        amountCash: totalCash,
        qty: quantity,
        request: requestText,
        clientKey: orderKey.current || undefined,
        files: filesOf(spec, form),
        secret: secretOf(spec, form),
      });
      if (transactionId) {
        track("purchase", {
          transaction_id: transactionId, currency: "KRW", value: totalCash,
          item_name: variant.name, quantity,
          items: [{ item_name: variant.name, price: variant.unitKrw, quantity }],
        });
      }
      onOrdered?.();
      toast.success(`주문 완료 — ${formatCash(totalCash)} 차감되었습니다.`);
      onClose();
    } catch (e) {
      const msg = e instanceof Error ? e.message : "주문에 실패했습니다.";
      toast.error(msg);
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const periodSelect = (
    <div>
      <label htmlFor="order-days" className="block text-xs font-medium text-slate-500">
        기간 <span className="text-slate-400">· {dayStep}일 단위</span>
      </label>
      <select id="order-days" value={periodDays} onChange={(e) => setDays(Number(e.target.value))}
        className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-white px-2 text-center text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100">
        {Array.from({ length: 8 }, (_, i) => (i + 1) * dayStep).map((d) => (
          <option key={d} value={d}>{d}일 ({d / 7}주)</option>
        ))}
      </select>
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="상품 주문"
      onClick={onClose}
    >
      <div
        ref={panelRef}
        data-clarity-mask="true"
        className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-2xl bg-white p-6 shadow-xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <h2 className="text-lg font-bold text-slate-900">{item.name}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="rounded-full p-2 text-slate-400 transition hover:bg-slate-100"
          >
            ✕
          </button>
        </div>
        <p className="mt-1 text-sm text-slate-500">
          {pack > 1 && `${displayPrice(item).main} / ${displayPrice(item).unit} · `}
          {formatKrw(variant.unitKrw)}
          {item.unit ? ` / ${item.unit}` : ""}
          {variant.name !== item.name && <span className="ml-1 text-emerald-700">({variant.name.slice(item.name.length + 3)} 포함)</span>}
        </p>

        {hasUnit && plan && (
          <div className="mt-5 grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="order-qty" className="block text-xs font-medium text-slate-500">
                하루 수량 <span className="text-slate-400">· {step.toLocaleString("ko-KR")}{item.unit?.replace(/^1/, "")} 단위</span>
              </label>
              <div className="mt-1.5 flex items-center gap-1.5">
                <button type="button" onClick={() => setQty((q) => fitQty(fitQty(q) - step))} aria-label="하루 수량 감소"
                  className="h-10 w-9 shrink-0 rounded-xl border border-slate-200 text-lg font-bold text-slate-500 hover:bg-slate-50">−</button>
                <input id="order-qty" type="number" min={minQty} step={step} value={qty}
                  onChange={(e) => setQty(Number(e.target.value) || minQty)} onBlur={() => setQty(fitQty(qty))}
                  className="h-10 min-w-0 flex-1 rounded-xl border border-slate-200 px-2 text-center text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100" />
                <button type="button" onClick={() => setQty((q) => fitQty(q) + step)} aria-label="하루 수량 증가"
                  className="h-10 w-9 shrink-0 rounded-xl border border-slate-200 text-lg font-bold text-slate-500 hover:bg-slate-50">+</button>
              </div>
            </div>
            {periodSelect}
            <p className="col-span-2 text-xs text-slate-500">
              총 {quantity.toLocaleString("ko-KR")}{item.unit?.replace(/^1/, "")} (일 {fitQty(qty).toLocaleString("ko-KR")} × {periodDays}일)
            </p>
          </div>
        )}

        {hasUnit && !plan && (
          <div className="mt-5">
            <label htmlFor="order-qty" className="block text-xs font-medium text-slate-500">
              수량 ({item.unit}{pack > 1 && " 묶음"})
              {(minQty > 1 || step > 1) && (
                <span className="ml-1 text-slate-400">
                  · 최소 {minQty.toLocaleString("ko-KR")}
                  {step > 1 && `, ${step.toLocaleString("ko-KR")} 단위`}
                </span>
              )}
            </label>
            <div className="mt-1.5 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setQty((q) => fitQty(fitQty(q) - step))}
                className="h-10 w-10 rounded-xl border border-slate-200 text-lg font-bold text-slate-500 hover:bg-slate-50"
                aria-label="수량 감소"
              >
                −
              </button>
              <input
                id="order-qty"
                type="number"
                min={minQty}
                step={step}
                value={qty}
                onChange={(e) => setQty(Number(e.target.value) || minQty)}
                onBlur={() => setQty(quantity)}
                className="h-10 flex-1 rounded-xl border border-slate-200 px-3 text-center text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
              />
              <button
                type="button"
                onClick={() => setQty((q) => fitQty(q) + step)}
                className="h-10 w-10 rounded-xl border border-slate-200 text-lg font-bold text-slate-500 hover:bg-slate-50"
                aria-label="수량 증가"
              >
                +
              </button>
            </div>
          </div>
        )}

        {!plan && item.spreadDays && (
          <div className="mt-3 space-y-1.5">
            {periodSelect}
            <p className="text-xs text-slate-500">
              총 {quantityText(item.unit, quantity)}을 {periodDays}일 동안 나눠 진행해요. 기간을 바꿔도 금액은 같아요.
            </p>
          </div>
        )}

        {spec && (
          <section aria-label="주문 정보" className="mt-5 rounded-2xl border border-slate-100 p-4">
            <h3 className="text-sm font-extrabold text-slate-900">주문 정보</h3>
            {spec.notices?.map((n) => (
              <p key={n} className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-900">
                {n}
              </p>
            ))}
            <div className="mt-3 space-y-3">
              {visibleFields(spec, form).map((f) => (
                <FieldInput key={f.key} f={f} value={form[f.key] ?? ""} onChange={(v) => setForm((prev) => ({ ...prev, [f.key]: v }))} />
              ))}
            </div>
          </section>
        )}

        <div className="mt-4">
          <div className="flex items-baseline justify-between gap-2">
            <label htmlFor="order-request" className="block text-xs font-medium text-slate-500">
              {spec?.note?.label ?? (spec ? "추가 요청사항" : "요청사항·전달 자료")}{" "}
              {spec?.note?.required ? <span className="text-rose-500">*</span> : <span className="text-slate-400">(선택)</span>}
            </label>
            <span className="num text-[11px] text-slate-400">
              {request.length.toLocaleString("ko-KR")}/{noteMax.toLocaleString("ko-KR")}자
            </span>
          </div>
          <textarea
            id="order-request"
            value={request}
            onChange={(e) => setRequest(e.target.value)}
            rows={spec?.note?.maxLength && spec.note.maxLength > NOTE_MAX ? 6 : 3}
            maxLength={noteMax}
            placeholder={
              spec?.note?.placeholder ??
              (spec ? "위에 없는 내용이 있으면 적어 주세요." : "블로그 주소, 매장 소개, 키워드, 참고 링크 등 작업에 필요한 자료를 적어 주세요.")
            }
            className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-base outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
          />
        </div>

        {variable && (
          <label className="mt-4 flex cursor-pointer items-start gap-2.5 rounded-xl bg-sky-50 px-4 py-3 text-[13px] leading-relaxed text-sky-950 ring-1 ring-sky-200">
            <input
              type="checkbox"
              checked={ackVariable}
              onChange={(e) => setAckVariable(e.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 rounded border-sky-300 text-emerald-600"
            />
            <span>
              <b>표시 금액은 시작 금액이에요.</b> {item.note ? `${item.note}. ` : ""}추가 금액이 생기면 작업 전에 따로 안내드려요.
              확인했어요.
            </span>
          </label>
        )}

        <div className="mt-4 space-y-2 rounded-xl bg-slate-50 px-4 py-3 text-sm">
          {hasUnit && (
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>단가 × 수량</span>
              <span className="num">
                {/* Pack units ("200명", "1,000건") show the pack count and the real total. */}
                {pack === 1
                  ? `${formatKrw(variant.unitKrw)} × ${quantityText(item.unit, quantity)}`
                  : `${formatKrw(variant.unitKrw)} × ${quantity.toLocaleString("ko-KR")} (총 ${quantityText(item.unit, quantity)})`}
              </span>
            </div>
          )}
          <div className="flex items-center justify-between">
            <span className="text-slate-500">차감 캐시</span>
            <span className="font-extrabold text-slate-900">{formatCash(totalCash)}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-500">보유 캐시</span>
            <span className={`font-semibold ${enough ? "text-slate-600" : "text-rose-600"}`}>
              {formatCash(balance)}
            </span>
          </div>
        </div>

        {loadError ? (
          <button
            type="button"
            onClick={() => void refreshWallet()}
            className="mt-5 w-full rounded-xl border border-slate-200 py-3.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            잔액을 불러오지 못했어요 · 다시 시도
          </button>
        ) : enough ? (
          <button
            type="button"
            onClick={handleOrder}
            disabled={loading || submitting}
            className="mt-5 w-full rounded-xl bg-emerald-600 py-3.5 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
          >
            {loading || submitting ? "결제 중…" : `${formatCash(totalCash)} 결제하기`}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              // Not onClose(): the order stays open underneath and comes back after the charge.
              onNeedCharge(totalCash - balance, { qty: quantity, request, form });
            }}
            className="mt-5 w-full rounded-xl bg-amber-500 py-3.5 text-sm font-semibold text-white transition hover:bg-amber-600"
          >
            캐시가 부족합니다 · 충전하러 가기
          </button>
        )}
        <div className="mt-4 rounded-xl bg-amber-50/70 px-4 py-3 text-[12px] leading-relaxed text-slate-600 ring-1 ring-amber-100">
          <p>
            노출·순위 같은 성과는 검색·플랫폼 환경에 따라 달라질 수 있어요.{" "}
            <Link href="/terms/" target="_blank" className="font-semibold underline underline-offset-2">
              이용약관
            </Link>
          </p>
          <p className="mt-1 text-slate-400">{vatNotice()}</p>
        </div>
        <p className="mt-3 text-center text-[11px] text-slate-400">
          {/* TODO(backend): 주문을 실제 작업 의뢰/대시보드와 연동. */}
          주문 내역과 진행 상황은 마이페이지에서 확인할 수 있어요.
        </p>
      </div>
    </div>
  );
}
