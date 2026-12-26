// Supabase Edge Function: 케이뱅크 입금 알림 → 무통장입금 충전 자동 확인.
//
// The owner's Android phone (MacroDroid) POSTs each 케이뱅크 notification here
// as plain text with the token in the "x-notify-token" header. verify_jwt=false:
// the token (Vault "bank_notify_token") is checked inside ingest_bank_deposit(),
// which also decides whether to credit. This function only parses and e-mails.
//
// Secrets: RESEND_API_KEY, ADMIN_NOTIFY_EMAIL, NOTIFY_FROM (shared with notify-admin).
// Setup: docs/BANK_AUTO_CONFIRM.md

import { createClient } from "npm:@supabase/supabase-js@^2.108.2";
import { parseNotification } from "./parse.ts";

const MAX_BODY = 2000;
const SITE = "https://selfmarketing.ai.kr";
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const won = (n: number) => `${Number(n).toLocaleString("ko-KR")}원`;

type Result = { status: string; reason?: string | null; amount?: number; requestAmount?: number | null; depositor?: string | null; cashAmount?: number | null; email?: string | null };

const REASON: Record<string, string> = {
  auto_off: "시험 모드라서 자동으로 충전하지 않았어요. 신청 내용과 맞으니 [입금 확인]을 눌러 주세요.",
  name_only: "금액과 이름은 신청과 맞지만 이름 뒤 숫자가 빠졌어요. 맞는 입금이면 [입금 확인]을 눌러 주세요.",
  over_limit: "자동 충전 한도를 넘는 금액이라 직접 확인이 필요해요.",
  repeat: "같은 내용의 알림이 하루 안에 다시 왔어요. 실제로 두 번 입금됐는지 확인해 주세요.",
  no_request: "이 금액으로 대기 중인 충전 신청이 없어요. 신청 없이 입금했거나 금액이 다를 수 있어요.",
  name_mismatch: "금액이 같은 신청은 있지만 입금자명이 달라요.",
  ambiguous: "맞는 신청이 여러 건이라 자동으로 고르지 않았어요.",
};

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  const token = req.headers.get("x-notify-token")?.trim();
  if (!token) return json({ error: "token required" }, 401);
  const raw = (await req.text()).slice(0, MAX_BODY).trim();

  const parsed = parseNotification(raw);
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data, error } = await admin.rpc("ingest_bank_deposit", {
    p_token: token,
    p_kind: parsed.kind,
    p_amount: parsed.amount,
    p_tokens: parsed.tokens,
    p_raw: raw,
  });
  if (error) {
    if (error.message.includes("bad_token")) return json({ error: "bad token" }, 401);
    console.error("ingest_bank_deposit", error.message);
    return json({ error: "failed" }, 500);
  }

  const result = data as Result;
  if (["credited", "would_match", "unmatched"].includes(result.status)) await mail(result);
  return json({ ok: true, status: result.status });
});

// Best effort: the deposit is already recorded, so a mail failure is only logged.
async function mail(r: Result): Promise<void> {
  const key = Deno.env.get("RESEND_API_KEY");
  if (!key) return;
  const to = (Deno.env.get("ADMIN_NOTIFY_EMAIL") ?? "cccompanymaster@gmail.com").split(",").map((s) => s.trim()).filter(Boolean);
  const from = Deno.env.get("NOTIFY_FROM") ?? "마케팅방주 알림 <noreply@selfmarketing.ai.kr>";
  const done = r.status === "credited";
  const title = done ? "입금 자동 확인 완료" : "입금 확인이 필요해요";
  const rows: [string, string][] = [
    ["입금액", won(r.amount ?? 0)],
    ...(r.reason === "amount_mismatch" ? ([["신청 금액", won(r.requestAmount ?? 0)]] as [string, string][]) : []),
    ...(r.depositor ? ([["신청 입금자명", r.depositor], ["회원", r.email ?? "-"]] as [string, string][]) : []),
    ...(done ? ([["적립 캐시", `${Number(r.cashAmount ?? 0).toLocaleString("ko-KR")}캐시`]] as [string, string][]) : []),
  ];
  const diff = (r.requestAmount ?? 0) - (r.amount ?? 0);
  const note = done
    ? "금액과 입금자명이 신청과 맞아서 캐시를 바로 적립했어요."
    : r.reason === "amount_mismatch"
      ? `입금자명은 맞지만 신청 금액보다 ${won(Math.abs(diff))} ${diff > 0 ? "적게" : "많이"} 들어왔어요. 충전하지 않았으니 고객에게 확인해 주세요.`
      : (REASON[r.reason ?? ""] ?? "관리자 페이지에서 확인해 주세요.");
  const html = `<div style="font-family:Apple SD Gothic Neo,Malgun Gothic,sans-serif;max-width:480px">
  <h2 style="margin:0 0 12px;font-size:18px">${title}</h2>
  <table style="border-collapse:collapse;width:100%;font-size:14px">${rows
    .map(([k, v]) => `<tr><td style="padding:6px 10px;color:#64748b;border-bottom:1px solid #e2e8f0;white-space:nowrap">${esc(k)}</td><td style="padding:6px 10px;border-bottom:1px solid #e2e8f0;font-weight:600">${esc(v)}</td></tr>`)
    .join("")}</table>
  <p style="font-size:14px;margin:16px 0">${esc(note)}</p>
  <a href="${SITE}/admin/#charges" style="display:inline-block;background:#047857;color:#fff;text-decoration:none;padding:10px 18px;border-radius:10px;font-weight:700">충전·입금 열기</a>
</div>`;
  const text = `${title}\n${rows.map(([k, v]) => `${k}: ${v}`).join("\n")}\n\n${note}\n${SITE}/admin/#charges`;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to, subject: `[마케팅방주] ${title} — ${won(r.amount ?? 0)}`, html, text }),
    });
    if (!res.ok) console.error("resend", res.status);
  } catch (e) {
    console.error("resend", e instanceof Error ? e.message : "failed");
  }
}
