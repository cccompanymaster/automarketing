import { useEffect, useState } from "react";
import styles from "./GoogleIndex.module.css";
import { getIndexReport } from "@/lib/siteTraffic";

type State = "yes" | "no" | "wait" | "error";
const labels = { no: "미색인", yes: "색인됨", wait: "집계 대기", error: "검사 실패", all: "전체" };
type Filter = keyof typeof labels;
type Report = {
  host: string; stale: boolean; checked: string; asOf: string;
  rows: { state: State; path: string; reason: string; inspected?: string }[];
  feeds: { url: string; sent?: number; checked?: number; error?: string }[];
};

function time(x?: string | number) {
  return x ? new Date(new Date(x).getTime() + 32400000).toISOString().slice(0,16).replace("T"," ") : "대기 중";
}

export function GoogleIndex() {
  const [report,setReport] = useState<Report>();
  const [error,setError] = useState(false);
  const [refresh,setRefresh] = useState(0);
  const [filter,setFilter] = useState<Filter>("no");
  const [query,setQuery] = useState("");
  useEffect(() => {
    let active = true;
    getIndexReport().then((value: Report) => {
      if (active) setReport(value);
    }).catch(() => { if (active) setError(true); });
    return () => { active = false; };
  },[refresh]);
  if (error) return <p role="alert">색인 자료를 불러오지 못했습니다. <button onClick={() => {setError(false);setRefresh(x => x+1);}}>다시 시도</button></p>;
  if (!report) return <p role="status">구글 색인 자료를 불러오고 있습니다.</p>;
  const rows = report.rows.filter(r => (filter === "all" || r.state === filter)
    && (r.path+" "+r.reason).toLowerCase().includes(query.toLowerCase().trim()));
  const counts = report.rows.reduce((n,r) => { n[r.state]++; return n; },
    {yes:0,no:0,wait:0,error:0,all:report.rows.length});
  return <section className={styles.panel}>
    <h2>구글 색인 현황</h2>
    <p>{report.host} · 구글 보고서 {report.asOf} · 확인 {time(report.checked)} (한국 시간)</p>
    {report.stale && <p role="alert">최근 36시간 안에 갱신되지 않아 마지막 성공 자료를 표시합니다.</p>}
    <div className={styles.filters} aria-label="색인 상태">
      {(Object.keys(labels) as Filter[]).map(key => <button key={key} type="button" aria-pressed={key===filter}
        onClick={()=>setFilter(key)}>{labels[key]}<b>{counts[key].toLocaleString("ko-KR")}</b></button>)}
    </div>
    <p>현재 사이트맵 기준입니다. 보고서보다 최근의 개별 검사를 우선합니다. 집계 대기는 보고서에 없는 주소입니다.</p>
    <details><summary>WebSub 발행 알림 · {report.feeds.some(f=>f.error)?"확인 필요":report.feeds.every(f=>f.sent)?"정상":"대기 중"}</summary>
      {report.feeds.map(f=><p key={f.url}>{new URL(f.url).pathname} · 확인 {time(f.checked)} · 허브 접수 {time(f.sent)} {f.error && " · 재시도 예정"}</p>)}</details>
    <input type="search" value={query} onChange={e=>setQuery(e.target.value)} aria-label="주소 또는 사유" placeholder="주소 또는 사유 검색" />
    <strong aria-live="polite">{labels[filter]} · {rows.length}건</strong>
    <div className={styles.results}>
      {rows.map(r=><div className={styles.row} key={r.path}>
        <a target="_blank" rel="noopener noreferrer" href={"https://"+report.host+r.path}>{r.path}</a>
        <span>{r.reason}</span><small>{r.inspected ? r.inspected+" · 개별 검사" : report.asOf}</small>
      </div>)}
      {!rows.length && <p>조건에 맞는 주소가 없습니다.</p>}
    </div>
  </section>;
}
