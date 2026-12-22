import { DurableObject } from "cloudflare:workers";

const ORIGIN = "https://selfmarketing.ai.kr";
const SUPABASE = "https://weytdwzwviamqrtzrjmg.supabase.co";
const SECTIONS = new Set(["home", "pricing", "store", "services", "tools", "blog", "column", "signup", "other"]);
const CHANNELS = new Set(["direct", "organic", "paid", "social", "ai", "referral", "campaign"]);
const DAY = 86400000;
const KST = 9 * 3600000;
const localDate = (time) => new Date(time + KST).toISOString().slice(0, 10);

function reply(status, data) {
  return new Response(data == null ? null : JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" },
  });
}

export class ViewCounts extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.storage = ctx.storage;
    this.sql = ctx.storage.sql;
    this.sql.exec("CREATE TABLE IF NOT EXISTS views (day TEXT, section TEXT, channel TEXT, n INTEGER NOT NULL, PRIMARY KEY(day, section, channel))");
    this.sql.exec("CREATE TABLE IF NOT EXISTS coverage (start_day TEXT PRIMARY KEY)");
  }

  async record(section, channel) {
    const now = Date.now(), day = localDate(now);
    this.sql.exec("INSERT INTO coverage SELECT ? WHERE NOT EXISTS(SELECT 1 FROM coverage)", day);
    this.sql.exec("INSERT INTO views VALUES (?, ?, ?, 1) ON CONFLICT(day, section, channel) DO UPDATE SET n=n+1", day, section, channel);
    if (await this.storage.getAlarm() === null) await this.storage.setAlarm(Math.floor((now + KST) / DAY + 1) * DAY - KST);
  }

  report(days) {
    const now = Date.now(), start = localDate(now - (days - 1) * DAY), end = localDate(now);
    const args = [start, end];
    return {
      start, end, firstDay: this.sql.exec("SELECT start_day FROM coverage LIMIT 1").toArray()[0]?.start_day ?? null,
      total: this.sql.exec("SELECT COALESCE(SUM(n),0) AS n FROM views WHERE day BETWEEN ? AND ?", ...args).one().n,
      byDay: this.sql.exec("SELECT day, SUM(n) AS n FROM views WHERE day BETWEEN ? AND ? GROUP BY day ORDER BY day", ...args).toArray(),
      byChannel: this.sql.exec("SELECT channel, SUM(n) AS n FROM views WHERE day BETWEEN ? AND ? GROUP BY channel ORDER BY n DESC", ...args).toArray(),
      bySection: this.sql.exec("SELECT section, SUM(n) AS n FROM views WHERE day BETWEEN ? AND ? GROUP BY section ORDER BY n DESC", ...args).toArray(),
    };
  }

  async alarm() {
    const now = Date.now();
    this.sql.exec("DELETE FROM views WHERE day < ?", localDate(now - 89 * DAY));
    if (this.sql.exec("SELECT 1 FROM views LIMIT 1").toArray().length) {
      await this.storage.setAlarm(Math.floor((now + KST) / DAY + 1) * DAY - KST);
    }
  }
}

const worker = {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.origin !== ORIGIN) return reply(404);
    const counts = () => env.VIEWS.get(env.VIEWS.idFromName("public-page-views"));
    if (url.pathname === "/site-metrics/view" && req.method === "POST") {
      if (req.headers.get("Origin") !== ORIGIN) return reply(403);
      // Only the two bounded labels travel to the collector, never request bodies or full referrers.
      const section = url.searchParams.get("section"), channel = url.searchParams.get("channel");
      if (!SECTIONS.has(section) || !CHANNELS.has(channel)) return reply(400);
      await counts().record(section, channel);
      return reply(204);
    }
    if (url.pathname !== "/site-metrics/report" || req.method !== "GET") return reply(404);
    const days = Number(url.searchParams.get("days") || 7);
    if (![7, 14].includes(days)) return reply(400);
    const authorization = req.headers.get("Authorization"), apikey = req.headers.get("apikey");
    if (!authorization?.startsWith("Bearer ") || !apikey) return reply(401);
    let authorized;
    try {
      const result = await fetch(SUPABASE + "/rest/v1/rpc/am_i_admin", {
        method: "POST", headers: { Authorization: authorization, apikey, "Content-Type": "application/json" },
        body: "{}", redirect: "manual", signal: AbortSignal.timeout(5500),
      });
      if (result.status === 401 || result.status === 403) return reply(403);
      if (!result.ok) return reply(503);
      authorized = (await result.json()) === true;
    } catch { return reply(503); }
    if (!authorized) return reply(403);
    if (url.searchParams.get("view") === "google") return env.SEARCH.fetch("https://search.internal/");
    return reply(200, await counts().report(days));
  },
};

export default worker;
