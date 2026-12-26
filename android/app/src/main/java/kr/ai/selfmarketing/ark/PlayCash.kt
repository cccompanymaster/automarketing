package kr.ai.selfmarketing.ark

import android.app.Activity
import androidx.compose.runtime.*
import com.android.billingclient.api.*

val cashPacks = listOf(1000,10000,30000,50000,100000,149000,300000).associateBy { "ark_cash_$it" }
fun recommendedPack(shortage:Long):String =
    if(shortage<=0)"ark_cash_10000" else cashPacks.entries.firstOrNull{it.value>=shortage}?.key?:cashPacks.keys.last()
class PlayCash(private val host:Activity,private val shop:ShopModel) {
    private val ok=BillingClient.BillingResponseCode.OK
    private val client by lazy {
        BillingClient.newBuilder(host.applicationContext).setListener { result, purchases ->
            when(result.responseCode){
                ok->process(purchases.orEmpty())
                BillingClient.BillingResponseCode.USER_CANCELED->shop.message="결제를 취소했어요."
                BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED->restore()
                else->shop.message="결제 상태를 확인해 주세요. 이미 결제했다면 구매 복원을 눌러 주세요."
            }
        }.enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
            .enableAutoServiceReconnection().build()
    }
    var details by mutableStateOf<Map<String,ProductDetails>>(emptyMap())
        private set
    var status by mutableStateOf(if(BuildConfig.PLAY_READY)"Google Play에 연결 중이에요." else "Google Play 상품 등록 전입니다. 결제할 수 없어요.")
    private var started=false
    fun start(){
        if(!BuildConfig.PLAY_READY||started)return
        started=true
        client.startConnection(object:BillingClientStateListener{
            override fun onBillingSetupFinished(result:BillingResult){
                if(result.responseCode!=ok){status="Google Play에 연결하지 못했어요.";started=false;return}
                val products=cashPacks.keys.map { QueryProductDetailsParams.Product.newBuilder().setProductId(it).setProductType(BillingClient.ProductType.INAPP).build() }
                client.queryProductDetailsAsync(QueryProductDetailsParams.newBuilder().setProductList(products).build()){r,d->
                    details=if(r.responseCode==ok)d.productDetailsList.filter { item->
                        val price=item.oneTimePurchaseOfferDetails
                        price?.priceCurrencyCode=="KRW" && price.priceAmountMicros==(cashPacks[item.productId]?:0)*1100000L
                    }.associateBy{it.productId} else emptyMap()
                    status=if(details.isEmpty())"사용 가능한 충전 상품이 없어요." else ""
                }
                restore(true)
            }
            override fun onBillingServiceDisconnected(){status="Google Play 연결을 확인해 주세요."}
        })
    }
    fun restore(silent:Boolean=false){
        if(!BuildConfig.PLAY_READY||!shop.loggedIn||shop.busy)return
        if(!client.isReady&&!started){start();return}
        // Let BillingClient auto-reconnect on the next API call.
        client.queryPurchasesAsync(QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.INAPP).build()){r,items->
            if(r.responseCode==ok)process(items,silent) else if(!silent)shop.message="구매 내역을 불러올 수 없어요."
        }
    }
    private fun process(items:List<Purchase>,silent:Boolean=false){
        val receipts=items.filter{it.purchaseState==Purchase.PurchaseState.PURCHASED && it.quantity==1 &&
            it.products.singleOrNull() in cashPacks.keys && it.accountIdentifiers?.obfuscatedAccountId==shop.playId}
            .map{it.purchaseToken to it.products.single()}
        when{
            receipts.isNotEmpty() && !shop.busy->shop.settle(receipts)
            items.any{it.purchaseState==Purchase.PurchaseState.PENDING}->shop.message="결제 대기 중입니다. 승인된 후에 적립돼요."
            items.isNotEmpty()->shop.message="결제한 회원 계정으로 구매 복원을 다시 시도해 주세요."
            !silent->shop.message="추가로 복원할 구매가 없습니다."
        }
    }
    fun buy(sku:String){
        val id=shop.playId?:return
        val d=details[sku]?:return
        if(!BuildConfig.PLAY_READY||shop.busy)return
        if(!client.isReady){shop.message="Google Play 연결을 다시 확인하고 있어요. 잠시 후 시도해 주세요.";restore(true);return}
        val item=BillingFlowParams.ProductDetailsParams.newBuilder().setProductDetails(d)
        d.oneTimePurchaseOfferDetails?.offerToken?.let{item.setOfferToken(it)}
        val params=BillingFlowParams.newBuilder().setObfuscatedAccountId(id).setProductDetailsParamsList(listOf(item.build())).build()
        if(client.launchBillingFlow(host,params).responseCode!=ok)shop.message="결제 창을 열 수 없어요. 잠시 후 다시 시도해 주세요."
    }
    fun close(){if(started)client.endConnection()}
}
