package kr.ai.selfmarketing.ark

import android.app.Application
import androidx.compose.runtime.*
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.*
import org.json.JSONArray
import org.json.JSONObject
import java.net.URL
import java.io.IOException
import java.security.MessageDigest
import java.util.UUID
import javax.net.ssl.HttpsURLConnection

data class Field(val key:String,val label:String,val type:String,val required:Boolean,val hint:String,val choices:List<String>)
data class Product(val name:String,val section:String,val summary:String,val pic:String,val price:Long,val min:Int,val step:Int,
    val unit:String,val note:String,val fields:List<Field>) {
    fun check(values:Map<String,String>):String? {
        for (f in fields) {
            val v=values[f.key].orEmpty().trim()
            if(v.length > (if(f.type=="textarea") 1000 else 300)) return "‘${f.label}’ 항목이 너무 길어요."
            if(f.required && v.isBlank()) return "‘${f.label}’ 항목을 입력해 주세요."
            if(v.isNotEmpty() && f.choices.isNotEmpty() && v !in f.choices) return "‘${f.label}’ 항목을 확인해 주세요."
            if(v.isNotBlank() && f.type=="url" && !Regex("https?://[a-zA-Z0-9.-]+[.][a-zA-Z]{2,}(/[^ ]*)?").matches(v)) return "https://로 시작하는 전체 주소를 입력해 주세요."
        }
        if(request(values).length>4000)return "요청사항을 4,000자 안으로 줄여 주세요."
        return null
    }
    fun request(values:Map<String,String>)=fields.mapNotNull{f->values[f.key]?.trim()?.takeIf{it.isNotBlank()}?.let{"[${f.label}] $it"}}.joinToString("\n")
}
fun JSONArray.strings()=List(length()){getString(it)}
fun products(app:Application):List<Product>{
    val a=app.assets.open("catalog.json").bufferedReader().use{JSONArray(it.readText())}
    return List(a.length()) { i->val p=a.getJSONObject(i)
        val fs=p.getJSONArray("fields")
        Product(p.getString("name"),p.getString("category"),p.getString("summary"),p.getString("pic"),p.getLong("amount"),
            p.getInt("minimum"),p.getInt("step"),p.getString("unit"),(listOf(p.optString("note"))+p.getJSONArray("notices").strings()).filter{it.isNotBlank()}.joinToString("\n"),
            List(fs.length()){j->val f=fs.getJSONObject(j)
                Field(f.getString("key"),f.getString("label"),f.getString("type"),f.optBoolean("required"),f.optString("placeholder"),f.optJSONArray("options")?.strings()?:emptyList())})
    }
}
data class Order(val title:String,val date:String,val amount:Long,val qty:Int,val state:String)
data class Account(val balance:Long,val orders:List<Order>)
private class Session(val id:String,val token:String)
class ShopError(val messageKo:String):Exception()
fun String.sha256()=MessageDigest.getInstance("SHA-256").digest(toByteArray()).joinToString(""){"%02x".format(it)}

private class StoreApi {
    private suspend fun call(path:String,session:Session?=null,body:JSONObject?=null):String=withContext(Dispatchers.IO) {
        val con = URL(BuildConfig.API_URL+path).openConnection() as HttpsURLConnection
        try {
            con.connectTimeout=12000
            con.readTimeout=22000
            con.instanceFollowRedirects=false
            con.useCaches=false
            con.setRequestProperty("apikey",BuildConfig.PUBLIC_CLIENT)
            con.setRequestProperty("Content-Type","application/json; charset=utf-8")
            if(session!=null)con.setRequestProperty("Authorization","Bearer "+session.token)
            if(body!=null){
                con.requestMethod="POST"
                con.doOutput=true
                con.outputStream.use{it.write(body.toString().toByteArray())}
            }
            val status=con.responseCode
            if(status !in 200..299){
                val err=con.errorStream?.bufferedReader()?.use{it.readText()}.orEmpty()
                throw ShopError(when{
                    status==429->"잠시 후 다시 시도해 주세요."
                    path.contains("auth/")->"이메일과 비밀번호를 확인해 주세요."
                    status==401->"로그인이 만료됐어요. 다시 로그인해 주세요."
                    path.contains("/functions/")->"결제 확인 대기 중이에요. 다시 결제하지 말고 ‘구매 복원’을 눌러 주세요."
                    err.contains("부족") || err.contains("insufficient")->"캐시가 부족합니다. 보유 금액을 확인해 주세요."
                    else->"처리하지 못했어요. 상품 가격과 주문 내역을 먼저 확인해 주세요."
                })
            }
            con.inputStream.bufferedReader().use{it.readText()}
        }finally{con.disconnect()}
    }
    suspend fun login(email:String,password:String):Session {
        val data=JSONObject(call("/auth/v1/token?grant_type=password",body=JSONObject().put("email",email.trim()).put("password",password)))
        return Session(UUID.fromString(data.getJSONObject("user").getString("id")).toString(),data.getString("access_token"))
    }
    suspend fun logout(s:Session){call("/auth/v1/logout?scope=local",s,JSONObject())}
    suspend fun account(s:Session):Account {
        val u="user_id=eq."+s.id
        val wallet=JSONArray(call("/rest/v1/cash_transactions?select=balance_after&$u&order=created_at.desc&limit=1",s))
        val orders=JSONArray(call("/rest/v1/orders?select=product_name,amount_cash,qty,status,created_at&$u&order=created_at.desc&limit=100",s))
        return Account(wallet.optJSONObject(0)?.getLong("balance_after")?:0,List(orders.length()){i->
            val r=orders.getJSONObject(i)
            Order(r.getString("product_name"),java.time.Instant.parse(r.getString("created_at")).atZone(java.time.ZoneId.of("Asia/Seoul")).toLocalDate().toString(),
                r.getLong("amount_cash"),r.optInt("qty",1),when(r.getString("status")){"received"->"접수";"in_progress"->"제작 중";"done"->"완료";"canceled"->"취소";else->"확인 중"})
        })
    }
    suspend fun invite(s:Session):String? {
        val result=JSONObject(call("/rest/v1/rpc/my_referral",s,JSONObject()))
        return result.optString("code").takeIf { it.matches(Regex("[A-F0-9]{10}")) }
    }
    suspend fun order(s:Session,p:Product,qty:Int,request:String,key:String){
        require(qty in p.min..100000 && (qty-p.min)%p.step==0 && (p.unit.isNotEmpty()||qty==1))
        val data=JSONObject().put("p_product_name",p.name).put("p_amount",p.price*qty).put("p_qty",qty)
            .put("p_request",request).put("p_client_key",key)
        UUID.fromString(call("/rest/v1/rpc/place_order",s,data).trim().trim('"'))
    }
    suspend fun confirm(s:Session,receipt:String,sku:String){
        val result=JSONObject(call("/functions/v1/play-credit",s,JSONObject().put("purchaseToken",receipt).put("productId",sku)))
        if(!result.optBoolean("ok"))throw ShopError("구매 확인을 다시 시도해 주세요.")
    }
}

class ShopModel(app:Application):AndroidViewModel(app){
    var inviteCode by mutableStateOf<String?>(null)
        private set
    var orderAccepted by mutableStateOf(false)
    var signInComplete by mutableStateOf(false)
    val draft=mutableStateMapOf<String,String>()
    val catalog=products(app)
    val connected=BuildConfig.API_URL.isNotEmpty() && BuildConfig.PUBLIC_CLIENT.isNotEmpty()
    private val api=StoreApi()
    private var session:Session?=null
    var loggedIn by mutableStateOf(false)
        private set
    val playId get()=session?.id?.sha256()
    var account by mutableStateOf<Account?>(null)
        private set
    var busy by mutableStateOf(false)
        private set
    var message by mutableStateOf("")
    private val attempts=app.getSharedPreferences("checkout-v1",0)
    private fun launch(block:suspend ()->Unit){
        if(busy)return
        message=""
        busy=true
        viewModelScope.launch{
            try{block()}
            catch(e:CancellationException){throw e}
            catch(e:ShopError){message=e.messageKo;if(e.messageKo.contains("만료"))clear()}
            catch(_:Exception){message="연결을 확인해 주세요. 주문·결제 중이었다면 내역을 먼저 확인해 주세요."}
            finally{busy=false}
        }
    }
    private fun clear(){draft.clear();inviteCode=null;orderAccepted=false;signInComplete=false;session=null;loggedIn=false;account=null}
    fun signIn(email:String,password:String)=launch{
        if(!connected)throw ShopError("회원 서버 연결이 필요한 테스트 빌드예요.")
        val s=api.login(email,password)
        session=s;loggedIn=true
        signInComplete=true
        account=api.account(s)
        // Invitation availability must never block checkout or sign-in.
        viewModelScope.launch {
            try { val value=api.invite(s); if(session===s)inviteCode=value }
            catch(e:CancellationException){ throw e }
            catch(_:Exception){ /* Fall back to sharing the installation URL only. */ }
        }
    }
    fun signOut(){
        if(busy)return
        val s=session?:return
        clear();message=""
        viewModelScope.launch{runCatching{api.logout(s)}}
    }
    fun refresh()=launch{session?.let{account=api.account(it)}}
    fun submit(p:Product,qty:Int,values:Map<String,String>)=launch{
        val s=session?:throw ShopError("먼저 로그인해 주세요.")
        p.check(values)?.let{throw ShopError(it)}
        val text=p.request(values)
        val fingerprint=listOf(s.id,p.name,qty.toString(),text).joinToString("\u0000").sha256()
        val key=attempts.getString(fingerprint,null)?:UUID.randomUUID().toString().also{
            if(!withContext(Dispatchers.IO){attempts.edit().putString(fingerprint,it).commit()})throw IOException()
        }
        api.order(s,p,qty,text,key)
        attempts.edit().remove(fingerprint).apply()
        account=null
        draft.keys.filter { it.startsWith(p.name+":") }.forEach { draft.remove(it) }
        orderAccepted=true
        message="주문을 접수했어요."
        try { account=api.account(s) }
        catch(e:CancellationException){throw e}
        catch(_:Exception){message="주문 접수 완료 · 다시 주문하지 마세요. 내 주문을 새로고침해 주세요."}
    }
    fun settle(receipts:List<Pair<String,String>>)=launch{
        val s=session?:throw ShopError("결제하신 계정으로 로그인하고 구매 복원을 눌러 주세요.")
        var failed=0
        for((token,sku) in receipts){
            try { api.confirm(s,token,sku) }
            catch(e:CancellationException){throw e}
            catch(_:Exception){failed++}
        }
        account=api.account(s)
        message=if(failed==0)"충전 확인이 끝났어요. 보유 캐시를 확인해 주세요." else "확인하지 못한 결제가 "+failed+"건 있어요. 구매 복원을 다시 눌러 주세요."
    }
}
