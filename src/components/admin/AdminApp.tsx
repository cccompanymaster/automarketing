"use client";

// Admin-only dashboard. Visible only to users in the NEXT_PUBLIC_ADMIN_EMAILS
// allowlist; everyone else is redirected. That check only hides the UI — the
// data comes from admin-only RPCs that the server refuses to non-admins
// (see lib/admin.ts). Demo placeholders are shown only in stub mode.

import { AdminChargeRequests } from "@/components/AdminChargeRequests";
import { BankAutoPanel } from "@/components/admin/BankAutoPanel";
import { GoogleIndex } from "./GoogleIndex";
import { AdminTraffic } from "@/components/admin/AdminTraffic";
import { AdminHome } from "@/components/admin/AdminHome";
import { AdminMargins } from "@/components/admin/AdminMargins";
import { AdminContent, type ContentSummary } from "@/components/admin/AdminContent";
import { AdminLinks } from "@/components/admin/AdminLinks";
import { ADMIN_TABS, type AdminTab } from "@/components/admin/tabs";
import { AdminInquiries } from "@/components/AdminInquiries";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";
import { useIsAdmin } from "@/components/useIsAdmin";
import { AdminLockGate } from "@/components/admin/AdminLockGate";
import { isAdminUnlocked, lockAdmin } from "@/lib/adminLock";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { formatCash } from "@/lib/cash";
import { adminChargeBonuses, adminGrantChargeBonus, BONUS_RATES, bonusFor, type ChargeBonus } from "@/lib/chargeBonus";
import { downloadOrderFile, orderFileUrl } from "@/lib/orderFiles";
import { PROVIDER_LABEL } from "@/lib/socialAuth";
import {
  adminOrderSecret,
  getAdminOverview,
  isAdminBackendConfigured,
  updateOrderStatus,
  type AdminOverview,
} from "@/lib/admin";
import { AdminChatMisses } from "@/components/admin/AdminChatMisses";
import { MemberMore, WithdrawnMembers } from "@/components/admin/MemberWithdrawal";
import { PointDialog, PointSearch } from "@/components/admin/MemberPoints";
import type { PointMember } from "@/lib/memberPoints";
import { AdminRoles, grantAdmin, useAdminAccounts } from "@/components/admin/AdminRoles";
import { ORDER_STATUS_LABEL, ORDER_STATUSES, type OrderStatus } from "@/lib/orders";
import { toast } from "sonner";
import {
  adminListDeliverables,
  adminUploadDeliverable,
  type Deliverable,
} from "@/lib/deliverables";

function fmtDate(iso: string): string {
  return new Date(iso).toLocaleString("ko-KR", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function AdminApp({ content }: { content: ContentSummary }) {
  const { user, isAuthenticated, hydrated } = useAuth();
  const { isAdmin } = useIsAdmin();
  const [, setUnlockTick] = useState(0);
  // Admins pass the page lock first (lib/adminLock.ts); the dashboard and its
  // data loads mount only after that. Non-admins go to AdminDashboard, which
  // redirects them.
  if (hydrated && isAuthenticated && isAdmin && user && !isAdminUnlocked(user.id)) {
    return <AdminLockGate userId={user.id} onUnlock={() => setUnlockTick((n) => n + 1)} />;
  }
  return <AdminDashboard content={content} />;
}

function AdminDashboard({ content }: { content: ContentSummary }) {
  const router = useRouter();
  const { user, isAuthenticated, hydrated } = useAuth();
  const { isAdmin, checked: adminChecked } = useIsAdmin();
  const [data, setData] = useState<AdminOverview | null>(null);
  const [pointMember, setPointMember] = useState<PointMember | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloading, setReloading] = useState(false);
  // Tab in the URL hash (#orders…) so reload / back keep the same screen.
  const [tab, setTabState] = useState<AdminTab>("home");
  useEffect(() => {
    const read = () => {
      const h = window.location.hash.slice(1) as AdminTab;
      setTabState(ADMIN_TABS.some((t) => t.key === h) ? h : "home");
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);
  const setTab = (t: AdminTab) => {
    history.replaceState(history.state, "", t === "home" ? window.location.pathname : `#${t}`);
    setTabState(t);
    window.scrollTo({ top: 0 });
  };

  // `manual` = the 새로고침 button; the first load skips the spinner state so
  // nothing is set synchronously inside the mount effect.
  const load = async (manual = false) => {
    if (manual) setReloading(true);
    try {
      setData(await getAdminOverview());
      setLoadError(null);
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : "데이터를 불러오지 못했습니다.");
    } finally {
      setReloading(false);
    }
  };

  useEffect(() => {
    if (!hydrated) return;
    if (!isAuthenticated) {
      router.replace("/start");
      return;
    }
    if (adminChecked && !isAdmin) {
      router.replace("/mypage");
    }
  }, [hydrated, isAuthenticated, isAdmin, adminChecked, router]);

  useEffect(() => {
    if (hydrated && isAuthenticated && isAdmin) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- fetches the overview once the admin session is known
      void load();
    }
  }, [hydrated, isAuthenticated, isAdmin]);

  // Bonus cash already given per charge (admin → 충전·입금).
  const [bonuses, setBonuses] = useState<Map<string, ChargeBonus> | null>(null);
  const [chargeRefresh, setChargeRefresh] = useState(0);
  useEffect(() => {
    if (tab !== "charges" || !isAdmin) return;
    let alive = true;
    adminChargeBonuses()
      .then((m) => alive && setBonuses(m))
      .catch(() => alive && setBonuses(new Map()));
    return () => {
      alive = false;
    };
  }, [tab, isAdmin]);

  const changeStatus = async (orderId: string, status: OrderStatus) => {
    const order = data?.recentOrders.find((o) => o.id === orderId);
    if (!order || order.status === status) return;
    if (
      status === "canceled" &&
      !window.confirm(
        `주문을 취소하면 ${formatCash(order.amountCash)}가 ${order.userEmail} 회원에게 환불됩니다.\n취소한 주문은 되돌릴 수 없어요. 진행할까요?`,
      )
    ) {
      return;
    }
    const previous = order.status;
    const setStatus = (s: OrderStatus) =>
      setData(
        (prev) =>
          prev && {
            ...prev,
            recentOrders: prev.recentOrders.map((o) => (o.id === orderId ? { ...o, status: s } : o)),
          },
      );
    setStatus(status); // optimistic
    try {
      await updateOrderStatus(orderId, status);
      toast.success(status === "canceled" ? "주문을 취소하고 캐시를 환불했어요." : "상태를 변경했어요.");
      if (status === "canceled") void load(); // balances changed
    } catch (e) {
      setStatus(previous);
      toast.error(e instanceof Error ? e.message : "상태를 변경하지 못했습니다.");
    }
  };

  if (!hydrated || !isAuthenticated || !isAdmin) return null;

  return (
    <>
      <SiteHeader />
      {/* Customer data: never in session recordings. */}
      <main data-clarity-mask="true" className="flex-1 bg-slate-50">
        <div className="mx-auto max-w-6xl px-5 pb-12 pt-20 lg:pt-10">
          <header className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 className="text-2xl font-bold text-slate-900">관리자 대시보드</h1>
              <p className="mt-2 text-sm text-slate-500">
                오늘 할 일, 매출·순이익, 주문·충전·문의·회원·상품을 한곳에서 관리해요. ({user?.email})
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void load(true)}
                disabled={reloading}
                className="flex min-h-9 items-center rounded-full border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-600 transition hover:border-emerald-300 disabled:opacity-50"
              >
                {reloading ? "불러오는 중…" : "새로고침"}
              </button>
              <button
                type="button"
                onClick={() => {
                  lockAdmin(user?.id);
                  window.location.reload();
                }}
                className="flex min-h-9 items-center rounded-full border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-600 transition hover:border-rose-300 hover:text-rose-700"
              >
                🔒 잠그기
              </button>
              <span className="rounded-full bg-slate-900 px-3 py-1 text-xs font-semibold text-white">
                ADMIN
              </span>
            </div>
          </header>

          <nav aria-label="관리 메뉴" className="sticky top-0 z-20 -mx-5 mt-5 overflow-x-auto border-b border-slate-200 bg-slate-50/95 px-5 backdrop-blur [scrollbar-width:none]">
            <ul className="flex gap-1">
              {ADMIN_TABS.map((t) => (
                <li key={t.key}>
                  <button
                    type="button"
                    onClick={() => setTab(t.key)}
                    aria-current={tab === t.key ? "page" : undefined}
                    className={`flex min-h-11 items-center gap-1.5 whitespace-nowrap border-b-2 px-3 text-sm font-bold transition ${
                      tab === t.key ? "border-emerald-600 text-emerald-800" : "border-transparent text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    <span aria-hidden="true">{t.icon}</span>
                    {t.label}
                  </button>
                </li>
              ))}
            </ul>
          </nav>

          {!isAdminBackendConfigured && (
            <div className="mt-5 rounded-xl bg-amber-50 px-4 py-3 text-center text-xs text-amber-700">
              현재 <b>데모 데이터</b>입니다. 백엔드(Supabase) 연결 시 실제 회원·주문·충전 데이터로 자동 전환됩니다.
            </div>
          )}

          {loadError && (
            <div className="mt-5 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">
              <b>데이터를 불러오지 못했어요.</b> {loadError}
              <br />
              <span className="text-xs text-rose-600">
                관리자 이메일이 Supabase의 admin_users 테이블에 등록돼 있어야 합니다.
              </span>
            </div>
          )}

          {tab === "traffic" && <AdminTraffic />}
          {tab === "google" && <GoogleIndex />}
          {tab === "home" && <AdminHome content={content} onGo={setTab} />}
          {tab === "margins" && <AdminMargins />}
          {tab === "content" && <AdminContent content={content} />}
          {tab === "links" && <AdminLinks />}
          {tab === "chat" && <AdminChatMisses />}
          {tab === "charges" && (
            <>
              <AdminChargeRequests refreshKey={chargeRefresh} onChanged={() => void load()} />
              <BankAutoPanel onRefresh={() => setChargeRefresh((n) => n + 1)} />
            </>
          )}
          {tab === "inquiries" && <AdminInquiries />}
          {tab === "deliverables" && <DeliverablesPanel />}

          {["orders", "charges", "members"].includes(tab) &&
            (!data ? (
            !loadError && <p className="mt-10 text-center text-sm text-slate-400">불러오는 중…</p>
          ) : (
            <>
              {tab === "orders" && (
              <Panel title={`최근 주문 (${data.recentOrders.length})`}>
                {data.recentOrders.length === 0 ? (
                  <Empty>아직 주문이 없어요.</Empty>
                ) : (
                  <Table head={["주문", "회원", "금액", "상태", "시각"]}>
                    {data.recentOrders.map((o) => (
                      <tr key={o.id} className="border-t border-slate-50 align-top">
                        <td className="px-3 py-3">
                          <p className="font-medium text-slate-800">
                            {o.productName}
                            {o.qty > 1 && <span className="ml-1 text-slate-400">×{o.qty}</span>}
                          </p>
                          {o.request && (
                            <p className="mt-1 max-w-md whitespace-pre-wrap rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs leading-relaxed text-slate-600">
                              요청: {o.request}
                            </p>
                          )}
                          <OrderExtras order={o} />
                        </td>
                        <td className="px-3 py-3 text-slate-500">{o.userEmail}</td>
                        <td className="px-3 py-3 font-semibold tabular-nums text-slate-700">
                          {formatCash(o.amountCash)}
                        </td>
                        <td className="px-3 py-3">
                          <div role="group" aria-label="주문 상태 변경" className="flex flex-wrap gap-1">
                            {ORDER_STATUSES.map((st) => {
                              const on = o.status === st;
                              return (
                                <button
                                  key={st}
                                  type="button"
                                  onClick={() => void changeStatus(o.id, st)}
                                  disabled={o.status === "canceled" || on}
                                  aria-pressed={on}
                                  className={`min-h-8 whitespace-nowrap rounded-lg px-2.5 text-xs font-bold transition ${
                                    on
                                      ? st === "canceled"
                                        ? "bg-slate-500 text-white"
                                        : "bg-emerald-600 text-white"
                                      : st === "canceled"
                                        ? "text-rose-600 ring-1 ring-rose-200 hover:bg-rose-50 disabled:opacity-40"
                                        : "text-slate-600 ring-1 ring-slate-200 hover:bg-emerald-50 hover:text-emerald-800 disabled:opacity-40"
                                  }`}
                                >
                                  {ORDER_STATUS_LABEL[st]}
                                </button>
                              );
                            })}
                          </div>
                          <p className="mt-1 text-[11px] text-slate-400">
                            {o.status === "canceled" ? "환불 완료 · 되돌릴 수 없음" : "바꾸면 고객 마이페이지에 바로 보여요"}
                          </p>
                        </td>
                        <td className="px-3 py-3 text-xs text-slate-400">{fmtDate(o.createdAt)}</td>
                      </tr>
                    ))}
                  </Table>
                )}
              </Panel>

              )}

              {tab === "charges" && (
              <Panel title="최근 충전 (캐시 적립 내역)">
                {data.recentCharges.length === 0 ? (
                  <Empty>아직 충전 내역이 없어요.</Empty>
                ) : (
                <Table head={["회원", "금액 · 보너스", "수단", "시각"]}>
                  {data.recentCharges.map((c) => (
                    <tr key={c.id} className="border-t border-slate-50 align-top">
                      <td className="px-3 py-3 text-slate-500">{c.userEmail}</td>
                      <td className="px-3 py-3">
                        <p className="font-semibold tabular-nums text-emerald-600">+{formatCash(c.amountCash)}</p>
                        <BonusCell
                          charge={c}
                          bonus={bonuses?.get(c.id)}
                          onGranted={(b) => setBonuses((prev) => new Map(prev ?? []).set(b.chargeId, b))}
                        />
                      </td>
                      <td className="px-3 py-3 text-slate-600">{c.method}</td>
                      <td className="px-3 py-3 text-xs text-slate-400">{fmtDate(c.createdAt)}</td>
                    </tr>
                  ))}
                </Table>
                )}
              </Panel>

              )}

              {tab === "members" && (
              <>
              {isAdminBackendConfigured && (
                <PointSearch adminId={user?.id} onSelect={setPointMember} />
              )}
              {isAdminBackendConfigured && pointMember && (
                <PointDialog key={pointMember.id} member={pointMember}
                  onClose={() => setPointMember(null)} onGranted={() => void load()} />
              )}
              <MembersRoles myEmail={user?.email ?? ""}>
                {(adminSet, grant) => (
              <Panel title={`회원 (${data.members.length})`}>
                <Table head={["회원", "이름 · 연락처", "가입수단 · 유입", "보유 캐시", "동의", "가입일"]}>
                  {data.members.map((m) => (
                    <tr key={m.id} className="border-t border-slate-50">
                      <td className="px-3 py-3 font-medium text-slate-800">
                        {m.email}
                        {adminSet?.has(m.email.toLowerCase()) ? (
                          <span className="ml-1.5 rounded bg-slate-900 px-1.5 py-0.5 text-[11px] font-semibold text-white">관리자</span>
                        ) : (
                          adminSet && (
                            <button
                              type="button"
                              onClick={() => void grant(m.email)}
                              className="ml-1.5 rounded px-1.5 py-0.5 text-[11px] font-semibold text-slate-500 ring-1 ring-slate-200 hover:bg-slate-50"
                            >
                              관리자로 지정
                            </button>
                          )
                        )}
                      </td>
                      <td className="px-3 py-3 text-slate-600">
                        {m.name || <span className="text-slate-300">-</span>}
                        {m.phone && <p className="text-xs tabular-nums text-slate-400">{m.phone}</p>}
                      </td>
                      <td className="px-3 py-3 text-slate-500">
                        {PROVIDER_LABEL[m.provider]}
                        {/* Naver login terms forbid passing Naver-provided data
                            to third parties, whatever the member consented to. */}
                        {m.provider === "naver" && (
                          <span className="ml-1.5 rounded bg-rose-50 px-1.5 py-0.5 text-[11px] font-semibold text-rose-600">
                            제3자 제공 불가
                          </span>
                        )}
                        {m.source && <p className="mt-0.5 min-w-44 break-keep text-xs text-slate-500">유입: {m.source}</p>}
                      </td>
                      <td className="px-3 py-3 font-semibold tabular-nums text-slate-700">
                        {formatCash(m.balance)}
                        {isAdminBackendConfigured && user?.id !== m.id && (
                          <button type="button" onClick={() => setPointMember(m)}
                            className="mt-1 block whitespace-nowrap rounded-lg bg-indigo-50 px-2.5 py-2 text-xs font-bold text-indigo-700 hover:bg-indigo-100">
                            포인트 지급
                          </button>
                        )}
                      </td>
                      <td className="px-3 py-3">
                        <ConsentBadge label="제3자" on={m.thirdParty} />
                        <ConsentBadge label="마케팅" on={m.marketing} />
                      </td>
                      <td className="px-3 py-3 text-xs text-slate-400">
                        {fmtDate(m.joinedAt)}
                        {isAdminBackendConfigured && <MemberMore member={m} onDone={() => void load()} />}
                      </td>
                    </tr>
                  ))}
                </Table>
              </Panel>
                )}
              </MembersRoles>
              {isAdminBackendConfigured && <WithdrawnMembers />}
              </>
              )}
            </>
          ))}
        </div>
      </main>
      <SiteFooter />
    </>
  );
}

// Upload work output (e.g. a ghost-written draft) to a member for confirmation,
// and track review states. Stub mode stores rows in this browser's localStorage
// (upload to your own email to demo the member view on /mypage).
function DeliverablesPanel() {
  const [rows, setRows] = useState<Deliverable[]>([]);
  const [email, setEmail] = useState("");
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [busy, setBusy] = useState(false);

  const load = () => adminListDeliverables().then(setRows).catch(() => {});

  useEffect(() => {
    void load();
  }, []);

  const upload = async () => {
    if (!email.trim() || !title.trim() || !content.trim()) {
      toast.error("고객 이메일, 제목, 내용을 모두 입력해 주세요.");
      return;
    }
    setBusy(true);
    try {
      await adminUploadDeliverable({ userEmail: email, title, content });
      toast.success("고객의 마이페이지에 산출물을 게시했어요.");
      setTitle("");
      setContent("");
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "업로드에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="mt-8 overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm">
      <h2 className="border-b border-slate-100 px-5 py-4 text-base font-bold text-slate-900">
        산출물 게시
      </h2>
      <div className="grid gap-6 p-5 lg:grid-cols-2">
        {/* Upload form */}
        <div>
          <p className="text-xs text-slate-500">
            원고 대필 등 작업 결과를 올리면 해당 고객의 마이페이지의 <b>받은 산출물</b>에 표시됩니다.
          </p>
          <div className="mt-4 space-y-3">
            <div>
              <label htmlFor="dlv-email" className="text-xs font-semibold text-slate-500">
                고객 이메일
              </label>
              <input
                id="dlv-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="customer@example.com"
                className="mt-1 w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm outline-none transition focus:border-emerald-400"
              />
            </div>
            <div>
              <label htmlFor="dlv-title" className="text-xs font-semibold text-slate-500">
                제목
              </label>
              <input
                id="dlv-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="예) [원고 대필] ○○카페 보도자료 초안 v1"
                className="mt-1 w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm outline-none transition focus:border-emerald-400"
              />
            </div>
            <div>
              <label htmlFor="dlv-content" className="text-xs font-semibold text-slate-500">
                내용 (원고 본문)
              </label>
              <textarea
                id="dlv-content"
                value={content}
                onChange={(e) => setContent(e.target.value)}
                rows={7}
                placeholder="고객이 확인할 원고/자료 내용을 붙여넣으세요."
                className="mt-1 w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm outline-none transition focus:border-emerald-400"
              />
            </div>
            <button
              type="button"
              onClick={upload}
              disabled={busy}
              className="w-full rounded-xl bg-slate-900 py-3 text-sm font-bold text-white transition hover:bg-slate-800 disabled:opacity-60"
            >
              {busy ? "업로드 중…" : "산출물 게시하기"}
            </button>
          </div>
        </div>

        {/* Published materials */}
        <div>
          <p className="text-xs font-semibold text-slate-500">게시한 산출물 ({rows.length})</p>
          {rows.length === 0 ? (
            <p className="mt-4 rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-400">
              아직 업로드한 자료가 없습니다.
            </p>
          ) : (
            <ul className="mt-3 max-h-96 space-y-2 overflow-y-auto pr-1">
              {rows.map((d) => (
                <li key={d.id} className="rounded-xl border border-slate-100 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="min-w-0 truncate text-sm font-semibold text-slate-800">{d.title}</p>
                  </div>
                  <p className="mt-1 text-xs text-slate-400">
                    {d.userEmail} · {fmtDate(d.createdAt)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="px-5 py-8 text-center text-sm text-slate-400">{children}</p>;
}

function ConsentBadge({ label, on }: { label: string; on: boolean | null }) {
  const style =
    on === null
      ? "bg-slate-50 text-slate-300"
      : on
        ? "bg-emerald-50 text-emerald-700"
        : "bg-slate-100 text-slate-400";
  return (
    <span className={`mr-1 inline-block rounded px-1.5 py-0.5 text-[11px] font-semibold ${style}`}>
      {label} {on === null ? "-" : on ? "O" : "X"}
    </span>
  );
}

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-8 overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm">
      <h2 className="border-b border-slate-100 px-5 py-4 text-base font-bold text-slate-900">
        {title}
      </h2>
      <div className="overflow-x-auto">{children}</div>
    </section>
  );
}

/** Attachments (signed links on click) and the account password, when the order has them. */
/** Members tab: the admin-roles panel plus who is admin, for the member rows. */
function MembersRoles({
  myEmail,
  children,
}: {
  myEmail: string;
  children: (adminSet: Set<string> | null, grant: (email: string) => Promise<boolean>) => React.ReactNode;
}) {
  const { admins, error, reload } = useAdminAccounts();
  const adminSet = admins ? new Set(admins.map((a) => a.email)) : null;
  return (
    <>
      {children(adminSet, (email) => grantAdmin(email.toLowerCase(), reload))}
      <AdminRoles myEmail={myEmail} admins={admins} error={error} reload={reload} />
    </>
  );
}

function BonusCell({
  charge,
  bonus,
  onGranted,
}: {
  charge: AdminOverview["recentCharges"][number];
  bonus: ChargeBonus | undefined;
  onGranted: (b: ChargeBonus) => void;
}) {
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState(() => String(bonusFor(charge.amountCash, 0.05)));
  const [memo, setMemo] = useState("");
  const [busy, setBusy] = useState(false);

  if (bonus) {
    return (
      <p className="mt-1 whitespace-nowrap text-xs font-semibold text-violet-700" title={bonus.memo}>
        🎁 보너스 +{formatCash(bonus.amount)}
      </p>
    );
  }
  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-1 whitespace-nowrap rounded-lg px-2 py-1 text-xs font-bold text-violet-700 ring-1 ring-violet-200 hover:bg-violet-50"
      >
        🎁 보너스 주기
      </button>
    );
  }

  const n = Number(amount.replace(/[^\d]/g, ""));
  const grant = async () => {
    if (!window.confirm(`${charge.userEmail} 회원에게 충전 보너스 ${formatCash(n)}를 지급할까요?\n충전 1건에 한 번만 줄 수 있고, 지급 후에는 되돌릴 수 없어요.`)) return;
    setBusy(true);
    try {
      onGranted(await adminGrantChargeBonus(charge.id, n, memo));
      toast.success(`보너스 ${formatCash(n)}를 지급했어요.`);
      setOpen(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "보너스를 지급하지 못했어요.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-2 w-56 space-y-2 rounded-xl bg-violet-50/60 p-2.5 ring-1 ring-violet-100">
      <label className="block text-[11px] font-semibold text-violet-900" htmlFor={`bonus-${charge.id}`}>
        충전 보너스 캐시
      </label>
      <input
        id={`bonus-${charge.id}`}
        inputMode="numeric"
        value={amount}
        onChange={(e) => setAmount(e.target.value)}
        className="w-full rounded-lg border border-violet-200 bg-white px-2.5 py-1.5 text-sm tabular-nums"
      />
      <div className="flex flex-wrap gap-1">
        {BONUS_RATES.map((r) => (
          <button
            key={r}
            type="button"
            onClick={() => setAmount(String(bonusFor(charge.amountCash, r)))}
            className="rounded-md bg-white px-1.5 py-0.5 text-[11px] font-semibold text-violet-700 ring-1 ring-violet-200"
          >
            {Math.round(r * 100)}% · {bonusFor(charge.amountCash, r).toLocaleString("ko-KR")}
          </button>
        ))}
      </div>
      <input
        value={memo}
        onChange={(e) => setMemo(e.target.value)}
        maxLength={200}
        placeholder="메모 (기본: 충전 보너스)"
        aria-label="보너스 메모 (고객 캐시 내역에 보여요)"
        className="w-full rounded-lg border border-violet-200 bg-white px-2.5 py-1.5 text-xs"
      />
      <p className="text-[10px] leading-snug text-violet-900/70">보너스는 지급일부터 6개월간 사용할 수 있어요. 만료일은 고객 캐시 내역에 표시됩니다.</p>
      <div className="flex gap-1.5">
        <button
          type="button"
          onClick={() => void grant()}
          disabled={busy || !n}
          className="flex-1 rounded-lg bg-violet-600 py-1.5 text-xs font-bold text-white hover:bg-violet-700 disabled:opacity-50"
        >
          {busy ? "지급 중…" : "지급"}
        </button>
        <button type="button" onClick={() => setOpen(false)} className="rounded-lg bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-500 ring-1 ring-slate-200">
          닫기
        </button>
      </div>
    </div>
  );
}

function OrderExtras({ order }: { order: AdminOverview["recentOrders"][number] }) {
  const [secret, setSecret] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const files = order.attachments ?? [];
  if (!files.length && !order.hasSecret) return null;
  const open = async (path: string) => {
    // Open the tab inside the click (mobile browsers block window.open after
    // an await), then point it at the signed link once it arrives.
    const tab = window.open("", "_blank");
    try {
      const url = await orderFileUrl(path);
      if (tab) {
        tab.opener = null;
        tab.location.href = url;
      } else {
        window.location.assign(url);
      }
    } catch (e) {
      tab?.close();
      toast.error(e instanceof Error ? e.message : "파일을 열지 못했어요.");
    }
  };
  const download = async (list: typeof files) => {
    setSaving(true);
    try {
      for (const f of list) {
        await downloadOrderFile(f);
        // Give the browser a moment between files so it doesn't drop any.
        if (list.length > 1) await new Promise((r) => setTimeout(r, 700));
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "내려받지 못했어요.");
    } finally {
      setSaving(false);
    }
  };
  const reveal = async () => {
    if (secret !== null) return setSecret(null);
    try {
      const s = await adminOrderSecret(order.id);
      setSecret(s ?? "(이미 삭제됨)");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "불러오지 못했어요.");
    }
  };
  return (
    <div className="mt-1.5 flex max-w-md flex-wrap items-center gap-1.5 text-xs">
      {files.length > 0 && (
        <span className="font-semibold text-slate-500">첨부 {files.length}개:</span>
      )}
      {files.map((f) => (
        <span key={f.path} className="inline-flex max-w-full items-center overflow-hidden rounded-lg border border-slate-200 bg-white">
          <button
            type="button"
            onClick={() => void open(f.path)}
            title="새 탭에서 보기"
            className="max-w-[12rem] truncate px-2 py-1 text-slate-600 hover:text-emerald-700"
          >
            📎 {f.name}
          </button>
          <button
            type="button"
            onClick={() => void download([f])}
            disabled={saving}
            aria-label={`${f.name} 다운로드`}
            className="border-l border-slate-200 px-2 py-1 font-semibold text-emerald-700 hover:bg-emerald-50 disabled:opacity-50"
          >
            ⬇ 저장
          </button>
        </span>
      ))}
      {files.length > 1 && (
        <button
          type="button"
          onClick={() => void download(files)}
          disabled={saving}
          className="rounded-lg bg-emerald-700 px-2.5 py-1 font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
        >
          {saving ? "내려받는 중…" : `⬇ 전체 저장 (${files.length})`}
        </button>
      )}
      {order.hasSecret && (
        <button type="button" onClick={() => void reveal()} className="rounded-lg border border-amber-200 bg-amber-50 px-2 py-1 font-semibold text-amber-800">
          {secret === null ? "🔑 계정 비밀번호 보기" : <span className="font-mono">{secret}</span>}
        </button>
      )}
    </div>
  );
}

function Table({ head, children }: { head: string[]; children: React.ReactNode }) {
  return (
    <table className="w-full min-w-[34rem] text-left text-sm">
      <thead>
        <tr className="text-xs text-slate-400">
          {head.map((h) => (
            <th key={h} className="px-3 py-2.5 font-semibold">
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>{children}</tbody>
    </table>
  );
}
