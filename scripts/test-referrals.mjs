import {PGlite} from "@electric-sql/pglite";
import {readFileSync as read} from "node:fs";
import {randomUUID} from "node:crypto";
import assert from "node:assert/strict";
const db=new PGlite();
const sql=f=>read("supabase/"+f+".sql","utf8").replaceAll("\r","");
const schema=sql("schema"), ops=sql("member_operations");
const pick=(src,start,end)=>{const i=src.indexOf(start),j=src.indexOf(end,i);assert(i>=0&&j>i,start);return src.slice(i,j)};
const func=(name)=>pick(schema,"create or replace function public."+name+"(","$$;")+"$$;";
const q=async(str,...args)=>(await db.query(str,args)).rows;
const val=async(...args)=>Object.values((await q(...args))[0])[0];
const log=msg=>console.log("ok",msg);
try {
await db.exec(`
create role anon;create role authenticated; create schema auth; create schema ark_ops;
create table auth.users(id uuid primary key, email_confirmed_at timestamptz, created_at timestamptz default clock_timestamp(),raw_user_meta_data jsonb default '{}');
create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('test.uid',true),'')::uuid $$;
create function public.is_admin() returns boolean language sql as $$select true$$;
`+["orders","consent_logs","cash_transactions"].map(t=>pick(schema,"create table if not exists public."+t+" (",");")+");").join("\n")+
"alter table public.orders add column request text;"+
pick(ops,"alter table public.cash_transactions","alter table public.deliverables")+
pick(ops,"create table ark_ops.bonus_lots","create function ark_ops.record_delivery")+func("place_order")+func("admin_update_order_status"));
await db.exec(sql("referrals"));
const login=uid=>val("select set_config('test.uid',$1,false)",uid);
const acct=async (verified=true,code=null)=>{
 const id=randomUUID();
 await q("insert into auth.users(id,email_confirmed_at,raw_user_meta_data) values($1,case when $2 then now() end,$3)",id,verified,JSON.stringify(code?{ark_invite:code}:{}));await login(id);return id
};
const consent=(id,code=null,terms=true)=>q("insert into public.consent_logs(user_id,terms,privacy,signup_invite) values($1,$2,true,$3)",id,terms,code);
const balance=u=>val("select coalesce(sum(amount),0)::int from public.cash_transactions where user_id=$1",u);
const order=amount=>val("select public.place_order('order',$1)",amount);
const state=(o,s)=>q("select public.admin_update_order_status($1,$2)",o,s);
const charge=(u,a)=>q("insert into public.cash_transactions(user_id,type,amount,balance_after) select $1,'charge',$2::bigint,coalesce(sum(amount),0)+$2 from public.cash_transactions where user_id=$1",u,a);
const host=await acct();
assert.equal(await val('select public.my_referral()'),null);
await db.exec("update ark_ops.referral_program set enabled=true,live_from=clock_timestamp()");
const code=(await val("select public.my_referral()")).code;
assert.equal(code,(await val("select public.my_referral()")).code);
assert.equal(await val("select public.referral_available($1)",code),false);
await consent(host,code);
assert.equal(await balance(host),0);
log("disabled, stable code, self");
let bad=await acct(false);await consent(bad,code);assert.equal(await balance(bad),0);
bad=await acct();await consent(bad,"FFFFFFFFFA");await consent(bad,code);assert.equal(await balance(bad),0);
bad=await acct();await consent(bad,code,false);assert.equal(await balance(bad),0);
await login(host);await consent(host,code);assert.equal(await balance(host),0);
log("unverified, missing consent, invalid, first signup only");
const u=await acct(true,code);
await consent(u); await consent(u);
assert.equal(await balance(host),1000);assert.equal(await balance(u),1000);
assert.equal(await val("select count(*)::int from ark_ops.bonus_lots where remaining=1000 and expires_at>now()+interval '5 months'"),2);
log("two grants exactly once, six month lots");
await charge(u,200000);
const first=await order(149000), second=await order(1000);
await state(second,"done");await state(first,"in_progress");
assert.equal(await balance(host),1000);
assert.equal(await val("select paid::int from ark_ops.referrals where member_id=$1",u),148000);
await state(first,"done");await state(first,"in_progress");await state(first,"done");
assert.equal(await balance(host),15800);log("first order not first done, net 148000 -> 14800, repeat completion");
await state(first,"canceled");assert.equal(await balance(host),1000);
assert.equal(await balance(u),200000);log("post-completion refund reverses unspent bonus and restores buyer");
const v=await acct();await consent(v,code);await consent(v,code);
assert.equal(await balance(host),2000);assert.equal(await balance(v),1000);
const b=await order(1000);await state(b,"done");assert.equal(await balance(host),2000);
log("social, bonus-only first order");
const w=await acct();await consent(w,code);await charge(w,1999);
const c=await order(1000);await state(c,"canceled");const d=await order(1999);await state(d,"done");assert.equal(await balance(host),3000);
log("first cancellation, no reward on second");
const z=await acct();await consent(z,code);await charge(z,1999);
const e=await order(2999);await state(e,"done");assert.equal(await balance(host),4199);
await login(host);await order(4100);await login(z);
const unused=await val("select remaining::int from ark_ops.bonus_lots l join ark_ops.referrals r on r.reward_tx=l.id where member_id=$1",z);
assert(unused>=0&&unused<=99);
await state(e,"canceled");assert.equal(await balance(host),99-unused);
assert.equal(await val("select review_cash::int from ark_ops.referrals where member_id=$1",z),199-unused);
log("integer rounding, spent bonus review without negative wallet");
assert.equal(await val("select count(*)::int from public.consent_logs where signup_invite is not null"),0);
assert.equal(await val("select has_function_privilege('anon','public.my_referral()','execute')"),false);
assert.equal(await val("select has_function_privilege('authenticated','ark_ops.invite_entry(uuid,bigint,text)','execute')"),false);
assert.equal(await val("select count(*)::int from (select balance_after,sum(amount) over(partition by user_id order by created_at,id) expected from public.cash_transactions) t where expected<>balance_after"),0);
log("access isolation, no codes in consents, balances reconciled");
} catch(e) {console.error(e.message,e.where?.slice(0,300),e.stack?.split("\n").filter(l=>l.includes("referrals.mjs")).slice(-1));process.exitCode=1}finally{await db.close()}
