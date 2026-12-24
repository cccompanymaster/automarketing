import {verify,PACKS,type Purchase} from "./policy.ts"
const sku="ark_cash_149000"
const item={productId:sku,productOfferDetails:{quantity:1,refundableQuantity:1,consumptionState:"CONSUMPTION_STATE_YET_TO_BE_CONSUMED"}}
const example:Purchase={regionCode:"KR",purchaseStateContext:{purchaseState:"PURCHASED"},obfuscatedExternalAccountId:"member",productLineItem:[item]}
Deno.test("Play credits use a fixed unique catalog",()=>{
  if(PACKS.size!==7||verify(example,sku,"member")?.amount!==149000)throw Error("amount")
})
for(const [name,data] of Object.entries({
  pending:{purchaseStateContext:{purchaseState:"PENDING"}},cancelled:{purchaseStateContext:{purchaseState:"CANCELLED"}},
  wrongOwner:{obfuscatedExternalAccountId:"other"},foreign:{regionCode:"US"},multipleItems:{productLineItem:[item,item]},
  differentSku:{productLineItem:[{...item,productId:"ark_cash_1000"}]},testReceipt:{testPurchaseContext:{}},
  refunded:{productLineItem:[{...item,productOfferDetails:{...item.productOfferDetails,refundableQuantity:0}}]},
  extraQuantity:{productLineItem:[{...item,productOfferDetails:{...item.productOfferDetails,quantity:2}}]},
  discounted:{productLineItem:[{...item,productOfferDetails:{...item.productOfferDetails,offerId:"trial"}}]},
  unknownConsumption:{productLineItem:[{...item,productOfferDetails:{...item.productOfferDetails,consumptionState:"UNKNOWN"}}]}
}))Deno.test("deny "+name,()=>{if(verify({...example,...data},sku,"member"))throw Error(name)})
Deno.test("consumed receipt requires a previous ledger record",()=>{
 const prior=verify({...example,productLineItem:[{...item,productOfferDetails:{...item.productOfferDetails,consumptionState:"CONSUMPTION_STATE_CONSUMED"}}]},sku,"member")
 if(!prior?.consumed)throw Error("cannot credit twice")
})
