// Supabase Edge Function. Never expose Google credentials or log receipt bodies.
import {createClient} from "npm:@supabase/supabase-js@2.89.0"
import {JWT} from "npm:google-auth-library@10.5.0"
import {PACKS,verify} from "./policy.ts"

const packageName="kr.ai.selfmarketing.ark"
const base="https://androidpublisher.googleapis.com/androidpublisher/v3/applications/"+packageName+"/purchases/"
const response=(status:number)=>Response.json({ok:status===200},{status,headers:{"Cache-Control":"no-store"}})
const digest=async (s:string)=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s))),x=>x.toString(16).padStart(2,"0")).join("")
Deno.serve(async (req:Request)=>{
  if(req.method!=="POST")return response(405)
  const headers=req.headers
  if(!headers.get("content-type")?.toLowerCase().startsWith("application/json")||Number(headers.get("content-length")??0)>6000)return response(400)
  const session=headers.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1]
  if(!session)return response(401)
  try {
    const mode=Deno.env.get("PLAY_CREDIT_MODE")
    if(mode!=="live"&&mode!=="isolated-test")return response(503)
    const url=Deno.env.get("SUPABASE_URL")!
    if(mode==="isolated-test" && Deno.env.get("PLAY_ISOLATED_TEST_URL")!==url)return response(503)
    const admin=createClient(url,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,{auth:{autoRefreshToken:false,persistSession:false}})
    const {data:{user},error}=await admin.auth.getUser(session)
    if(error||!user)return response(401)
    const raw=await req.text()
    if(raw.length>6000)return response(400)
    const {purchaseToken:token,productId:sku}=JSON.parse(raw)
    if(!PACKS.has(sku)||typeof token!=="string"||!/^[-a-zA-Z0-9_.~]+$/.test(token)||token.length>4096)return response(400)
    const sa=JSON.parse(Deno.env.get("PLAY_SERVICE_ACCOUNT_JSON")!)
    const client=new JWT({email:sa.client_email,key:sa.private_key,scopes:["https://www.googleapis.com/auth/androidpublisher"]})
    const {token:access}=await client.getAccessToken()
    if(!access)return response(503)
    const google=(path:string,method="GET")=>fetch(base+path,{method,headers:{Authorization:"Bearer "+access},redirect:"error",signal:AbortSignal.timeout(8000)})
    const t=encodeURIComponent(token)
    const auth=await google("productsv2/tokens/"+t)
    if(!auth.ok)return response(409)
    const check=verify(await auth.json(),sku,await digest(user.id),mode==="isolated-test")
    if(!check)return response(409)
    const paymentId="play:"+await digest(packageName+":"+token)
    if(check.consumed){
      const prior=await admin.from("payment_events").select("payment_id").eq("payment_id",paymentId).eq("user_id",user.id).eq("amount",check.amount).maybeSingle()
      return response(!prior.error&&prior.data?200:409)
    }
    // Same idempotent account ledger as the website. A failed consume can be retried
    // using the same purchase token without crediting the user twice.
    const credit=await admin.rpc("credit_payment",{p_uid:user.id,p_amount:check.amount,p_payment_id:paymentId,p_memo:"Google Play 충전"})
    if(credit.error)return response(503)
    const consumed=await google("products/"+sku+"/tokens/"+t+":consume","POST")
    return response(consumed.ok?200:503)
  } catch {return response(503)}
})
