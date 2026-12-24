export const PACKS = new Map([1000,10000,30000,50000,100000,149000,300000].map(n => ["ark_cash_"+n,n] as const))
export type Purchase = {
  purchaseStateContext?: { purchaseState?: string }
  testPurchaseContext?: unknown
  obfuscatedExternalAccountId?: string
  regionCode?: string
  productLineItem?: Array<{productId?:string, productOfferDetails?:{
    quantity?:number, refundableQuantity?:number, consumptionState?:string,
    rentOfferDetails?:unknown, preorderOfferDetails?:unknown, offerId?:string
  }}>
}

export function verify(p:Purchase,sku:string,ownerHash:string,testing=false) {
  const row=p.productLineItem?.[0], offer=row?.productOfferDetails, amount=PACKS.get(sku)
  if(!amount || p.purchaseStateContext?.purchaseState!=="PURCHASED" ||
      !!p.testPurchaseContext!==testing || p.regionCode!=="KR" || !ownerHash ||
      p.obfuscatedExternalAccountId!==ownerHash || p.productLineItem?.length!==1 ||
      row?.productId!==sku || !offer || offer.quantity!==1 || offer.refundableQuantity!==1 ||
      offer.rentOfferDetails || offer.preorderOfferDetails || offer.offerId) return null
  if(offer.consumptionState==="CONSUMPTION_STATE_CONSUMED")return {amount,consumed:true}
  return offer.consumptionState==="CONSUMPTION_STATE_YET_TO_BE_CONSUMED"?{amount,consumed:false}:null
}
