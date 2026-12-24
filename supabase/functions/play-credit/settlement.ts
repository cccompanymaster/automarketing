import {verify, type Purchase} from "./policy.ts"

// applyOnce must commit using the unique purchase identifier, even on retries.
// Match the resulting row before asking Play to consume the purchase.
export type Ledger = {
  applyOnce: (amount:number)=>Promise<boolean>
  matches: (amount:number)=>Promise<boolean>
  consume: ()=>Promise<boolean>
}
export async function settle(purchase: Purchase, sku:string, owner:string, testing:boolean, ledger:Ledger) {
  const check=verify(purchase,sku,owner,testing)
  if(!check)return 409
  if(check.consumed)return await ledger.matches(check.amount)?200:409
  if(!await ledger.applyOnce(check.amount))return 503
  if(!await ledger.matches(check.amount))return 503
  return await ledger.consume()?200:503
}
