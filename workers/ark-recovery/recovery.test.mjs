import test from "node:test";
import assert from "node:assert/strict";
import {serve} from "./index.mjs";

const host = "https://selfmarketing.ai.kr";
const get = path => new Request(host + path);
const down = () => new Response(null, {status:526});
const files = {PAGES_RUN:"test",ASSETS:{fetch: req => {
  assert.equal(new URL(req.url).search, "");
  return new Response("snapshot", {status: req.url.endsWith("/missing/") ? 404 : 200});
}}};
test("only fail over on transport and server errors", async () => {
  for (const status of [200,301,401,403,404,429]) {
    const res = new Response("origin",{status});
    assert.equal(await serve(get("/"),{},()=>res),res);
  }
  assert.equal(await (await serve(get("/?q=extra"),files,down)).text(),"snapshot");
  assert.equal((await serve(get("/missing/"),files,down)).status,404);
  assert.equal((await serve(get("/"),files,()=>{throw Error()})).status,200);
});
test("only fallback responses identify the archived deployment",async()=>{
  const backup = await serve(get("/"),files,down);
  assert.equal(backup.headers.get("X-Static-Fallback"),"github-pages-test");
  assert.equal(backup.headers.get("Cache-Control"),"no-cache");
  const live = await serve(get("/"),files,()=>new Response("origin"));
  assert.equal(live.headers.has("X-Static-Fallback"),false);
  assert.equal(await live.text(),"origin");
});
test("preserve ownership checks, API separation and canonical URLs",async()=>{
  assert.equal((await serve(get("/.well-known/acme-challenge/sample"),files,down)).status,526);
  assert.equal((await serve(get("/site-metrics/report"),files,down)).status,503);
  assert.equal((await serve(new Request(host,{method:"POST"}),files,down)).status,405);
  const www = await serve(new Request("https://www.selfmarketing.ai.kr/blog/?x=y"),files,down);
  assert.equal(www.headers.get("location"),host+"/blog/?x=y");
});
