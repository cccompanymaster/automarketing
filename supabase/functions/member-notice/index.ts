// The database supplies a single-event ticket. All mail fields come from the database.
import { createClient } from "npm:@supabase/supabase-js@2.108.2";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const mypage = "https://selfmarketing.ai.kr/mypage/";
const ok = () => new Response(null, { status: 204 });

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response(null, { status: 405 });
  const input = await req.json().catch(() => null);
  if (!uuid.test(input?.id ?? "") || !uuid.test(input?.ticket ?? "")) {
    return new Response(null, { status: 400 });
  }
  const client = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const args = { p_id: input.id, p_ticket: input.ticket };
  const { data: row, error } = await client.rpc("ark_notice_payload", args).maybeSingle();
  if (error) return new Response(null, { status: 503 });
  if (!row) return ok();
  const key = Deno.env.get("RESEND_API_KEY");
  if (!key) return new Response(null, { status: 503 });
  let subject: string;
  let message: string;
  const cash = Number(row.amount ?? 0).toLocaleString("ko-KR");
  switch (row.kind) {
    case "charge":
      subject = "캐시 충전이 완료됐어요";
      message = cash + "캐시가 적립됐습니다. 충전 내역은 마이페이지에서 확인하실 수 있습니다.";
      break;
    case "delivery":
      subject = "새 산출물이 도착했어요";
      message = "마이페이지의 ‘받은 산출물’에서 원고와 자료를 열어 보세요.";
      break;
    case "paid_expiry": {
      const date = new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", dateStyle: "long" })
        .format(new Date(Date.parse(row.due_at) - 1));
      subject = "유상 캐시 사용기한을 확인해 주세요";
      message = "마지막 충전·사용을 기준으로 계산한 사용기한은 " + date + "입니다. 안내 대상 잔액은 " +
        cash + "캐시입니다. 이 안내가 발송된 뒤 최소 30일간 사용할 수 있으며 충전하거나 사용하면 기한이 다시 계산됩니다.";
      break;
    }
    default: return new Response(null, { status: 422 });
  }
  const sent = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: "Bearer " + key, "Content-Type": "application/json",
      "Idempotency-Key": "ark-member/" + input.id },
    body: JSON.stringify({ from: Deno.env.get("NOTIFY_FROM") ?? "마케팅방주 알림 <noreply@selfmarketing.ai.kr>",
      to: [row.recipient], subject: "[마케팅방주] " + subject, text: message + "\n\n" + mypage }),
  });
  if (!sent.ok) return new Response(null, { status: 502 });
  const { error: saved } = await client.rpc("ark_notice_sent", args);
  return saved ? new Response(null, { status: 503 }) : ok();
});
