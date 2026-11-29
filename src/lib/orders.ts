// Order domain model. An order is created when a member spends cash on a
// product (see OrderModal). Pure types/helpers only — persistence lives in
// OrdersProvider (localStorage stub) or Supabase when configured.

export type OrderStatus = "received" | "in_progress" | "done" | "canceled";

/** Display labels (Korean UI). */
export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  received: "접수",
  in_progress: "제작중",
  done: "완료",
  canceled: "취소",
};

/** Tailwind chip styles per status. */
export const ORDER_STATUS_STYLE: Record<OrderStatus, string> = {
  received: "bg-sky-50 text-sky-700",
  in_progress: "bg-amber-50 text-amber-700",
  done: "bg-emerald-50 text-emerald-700",
  canceled: "bg-slate-100 text-slate-500",
};

/** The happy path shown to customers as steps: 접수 → 제작중 → 완료. */
export const ORDER_STEPS: OrderStatus[] = ["received", "in_progress", "done"];

/** What each status means for the customer (mypage, programs card). */
export const ORDER_STATUS_HINT: Record<OrderStatus, string> = {
  received: "작업 시작 전이에요. 키워드·원고 등 주문 내용 변경을 요청할 수 있어요.",
  in_progress: "제작이 시작됐어요. 주문 내용은 바꿀 수 없고, 원고는 컨펌 단계에서 승인하기 전까지 수정 요청할 수 있어요.",
  done: "작업이 끝났어요. 결과물은 '컨펌 요청'에서 확인하세요.",
  canceled: "취소된 주문이에요. 사용한 캐시는 환불됐어요.",
};

/** Customers can ask to change an order only before production starts. */
export function canRequestChange(o: Pick<Order, "status">): boolean {
  return o.status === "received";
}

/** Statuses an admin can move an order to (canceled handled separately). */
export const ORDER_STATUSES: OrderStatus[] = ["received", "in_progress", "done", "canceled"];

export interface Order {
  id: string;
  productName: string;
  /** Cash charged for this order. */
  amountCash: number;
  qty: number;
  status: OrderStatus;
  createdAt: string; // ISO
}

/** Orders still being worked on (shown as "진행 중인 프로그램"). */
export function isActiveOrder(o: Order): boolean {
  return o.status === "received" || o.status === "in_progress";
}
