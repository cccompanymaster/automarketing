"use client";

import { useEffect, useState } from "react";
import { channels, sections, getTrafficReport, type TrafficReport } from "@/lib/siteTraffic";
import { getAdminDashboard, type DashboardDay } from "@/lib/adminDashboard";
import { getSupabase } from "@/lib/supabase";

const quantity = (n: number) => n.toLocaleString("ko-KR");
function Breakdown({ title, rows }: { title: string; rows: { name: string; n: number }[] }) {
  return <section className="rounded-2xl bg-white p-5 ring-1 ring-slate-200">
    <h3 className="font-bold">{title}</h3>
    {rows.length ? <ul className="mt-3 divide-y divide-slate-100">{rows.map(row => <li key={row.name} className="flex justify-between gap-3 py-2 text-sm"><span>{row.name}</span><b>{quantity(row.n)}회</b></li>)}</ul>
      : <p className="mt-2 text-sm text-slate-500">집계된 조회가 없습니다.</p>}
  </section>;
}

export function AdminTraffic() {
  const [days, setDays] = useState(7);
  const [refresh, setRefresh] = useState(0);
  const [traffic, setTraffic] = useState<TrafficReport | null>(null);
  const [sales, setSales] = useState<DashboardDay[] | null>(null);
  const [warning, setWarning] = useState("");
  function reload(period: number) {
    setTraffic(null); setSales(null); setWarning("");
    setDays(period); setRefresh(x => x + 1);
  }
  useEffect(() => {
    let active = true;
    if (!getSupabase()) return;
    Promise.allSettled([getTrafficReport(days), getAdminDashboard()]).then(([views, business]) => {
      if (!active) return;
      if (views.status === "fulfilled") setTraffic(views.value);
      if (business.status === "fulfilled") {
        const today = Date.now() + 9 * 3600000;
        const from = new Date(today - (days - 1) * 86400000).toISOString().slice(0,10);
        const until = new Date(today).toISOString().slice(0,10);
        setSales(business.value.daily.filter(day => day.date >= from && day.date <= until));
      }
      const messages = [];
      if (views.status === "rejected") messages.push("방문 통계를 불러올 수 없습니다.");
      if (business.status === "rejected") messages.push("가입·주문 통계를 불러올 수 없습니다.");
      setWarning(messages.join(" "));
    });
    return () => { active = false; };
  }, [days, refresh]);
  if (!getSupabase()) return <p className="mt-6" role="status">운영 데이터 연결이 필요합니다.</p>;
  const saleTotal = (key: "orders" | "signups" | "revenue") => sales ? quantity(sales.reduce((sum, row) => sum + row[key], 0)) : "—";
  const daily = new Map(traffic?.byDay.map(row => [row.day, row.n]));
  const dates = [...new Set([...(sales ?? []).map(r => r.date), ...(traffic?.byDay ?? []).map(r => r.day)])].sort().reverse();
  return <section className="mt-6 space-y-4" aria-labelledby="traffic-title">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h2 id="traffic-title" className="text-lg font-extrabold">유입·전환</h2><p className="text-sm text-slate-600">오늘을 포함한 한국시간 기준 · {traffic ? traffic.start + " ~ " + traffic.end : "최근 " + days + "일"}</p></div>
      <div className="flex items-center gap-2"><select aria-label="조회 기간" className="rounded-lg border p-2 text-sm" value={days} onChange={e => reload(Number(e.target.value))}><option value={7}>최근 7일</option><option value={14}>최근 14일</option></select>
        <button className="rounded-lg border px-3 py-2 text-sm" onClick={() => reload(days)}>새로고침</button></div>
    </div>
    {warning && <p role="status" className="rounded-xl bg-amber-50 p-3 text-sm">{warning}</p>}
    {!warning && !traffic && !sales && <p role="status">불러오는 중…</p>}
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {[["공개 페이지 조회", traffic?.firstDay ? quantity(traffic.total) + "회" : "—"],["가입 완료",saleTotal("signups") + (sales ? "명" : "")],["주문",saleTotal("orders") + (sales ? "건" : "")],["주문 매출",saleTotal("revenue") + (sales ? "원" : "")]].map(([label,value]) => <div key={label} className="rounded-2xl bg-white p-4 ring-1 ring-slate-200"><p className="text-xs text-slate-600">{label}</p><strong className="mt-1 block text-xl">{value}</strong></div>)}
    </div>
    {traffic && <><p className="text-xs text-slate-600">{traffic.firstDay ? "조회 집계 시작일 " + traffic.firstDay + ". " : "첫 공개 페이지 조회를 기다리고 있습니다. "}유입 경로는 페이지를 처음 열었을 때의 출처입니다. 조회수는 같은 사람의 재방문을 포함합니다.</p>
      <div className="grid gap-4 md:grid-cols-2"><Breakdown title="유입 경로별 조회" rows={traffic.byChannel.map(r => ({name: channels[r.channel], n:r.n}))}/><Breakdown title="페이지 종류별 조회" rows={traffic.bySection.map(r => ({name: sections[r.section], n:r.n}))}/></div></>}
    {dates.length > 0 && <div className="overflow-x-auto rounded-2xl bg-white p-4 ring-1 ring-slate-200"><table className="w-full text-right text-sm"><caption className="pb-3 text-left font-bold">날짜별 실적</caption><thead><tr>{["날짜","조회","가입","주문","주문 매출"].map(t => <th scope="col" className="p-2 first:text-left" key={t}>{t}</th>)}</tr></thead>
      <tbody>{dates.map(date => {const row=sales?.find(r=>r.date===date); return <tr key={date} className="border-t border-slate-100"><th scope="row" className="p-2 text-left">{date}</th>
        <td>{traffic?.firstDay && date >= traffic.firstDay ? quantity(daily.get(date) ?? 0) : "—"}</td><td>{row ? quantity(row.signups) : "—"}</td><td>{row ? quantity(row.orders) : "—"}</td><td>{row ? quantity(row.revenue) + "원" : "—"}</td></tr>;})}</tbody></table></div>}
  </section>;
}
