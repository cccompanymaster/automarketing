import {settle,type Ledger} from "./settlement.ts"
import {type Purchase} from "./policy.ts"
const sku="ark_cash_149000"
function purchase(consumed=false):Purchase {
  return {regionCode:"KR",purchaseStateContext:{purchaseState:"PURCHASED"},obfuscatedExternalAccountId:"test-member",
    productLineItem:[{productId:sku,productOfferDetails:{quantity:1,refundableQuantity:1,
      consumptionState:consumed?"CONSUMPTION_STATE_CONSUMED":"CONSUMPTION_STATE_YET_TO_BE_CONSUMED"}}]}
}
function testWallet(){
  let balance=0, attempts=0
  const ledger:Ledger={
    applyOnce:async amount=>{if(!balance)balance+=amount;return true},
    matches:async amount=>balance===amount,
    consume:async ()=>++attempts>1,
  }
  return {ledger,balance:()=>balance,attempts:()=>attempts}
}
function expect(actual:unknown,desired:unknown){if(actual!==desired)throw Error("unexpected settlement result")}
Deno.test("consume retry and repeated receipt credit exactly once in model ledger",async()=>{
  const w=testWallet()
  const run=(consumed=false)=>settle(purchase(consumed),sku,"test-member",false,w.ledger)
  expect(await run(),503)
  expect(w.balance(),149000)
  expect(await run(),200)
  expect(await run(true),200)
  expect(w.balance(),149000)
  expect(w.attempts(),2)
})
Deno.test("no consumption before confirmed ledger write",async()=>{
  const w=testWallet()
  expect(await settle(purchase(),sku,"test-member",false,{...w.ledger,applyOnce:async()=>false}),503)
  expect(w.balance(),0)
  expect(await settle(purchase(),sku,"test-member",false,{...w.ledger,matches:async()=>false}),503)
  expect(w.attempts(),0)
})
Deno.test("missing previous ledger row is never reconstructed from consumed purchase",async()=>{
  const w=testWallet()
  expect(await settle(purchase(true),sku,"test-member",false,w.ledger),409)
  expect(w.balance(),0)
  expect(w.attempts(),0)
})
Deno.test("test and production receipts are isolated from each other",async()=>{
  const w=testWallet()
  expect(await settle(purchase(),sku,"test-member",true,w.ledger),409)
  expect(await settle({...purchase(),testPurchaseContext:{}},sku,"test-member",false,w.ledger),409)
  expect(w.balance(),0)
  expect(await settle({...purchase(),testPurchaseContext:{}},sku,"test-member",true,w.ledger),503)
  expect(w.balance(),149000)
})
Deno.test("unrelated member cannot redeem receipt",async()=>{
  const w=testWallet()
  expect(await settle(purchase(),sku,"another-member",false,w.ledger),409)
  expect(w.balance(),0)
  expect(w.attempts(),0)
})