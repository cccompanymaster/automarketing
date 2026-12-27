package kr.ai.selfmarketing.ark

import android.app.Application
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.OpenableColumns
import android.webkit.MimeTypeMap
import androidx.compose.runtime.*
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.*
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.io.IOException
import java.security.MessageDigest
import java.time.OffsetDateTime
import java.time.ZoneId
import java.util.UUID

/** Shown only while another field has this value. */
data class ShowIf(val key:String,val value:String)
/** Choosing [pick] orders the "<name> + <suffix>" row, which the server prices on its own. */
data class AddOn(val pick:String,val price:Long,val suffix:String)
data class Field(val key:String,val label:String,val type:String,val required:Boolean,val hint:String,val choices:List<String>,
    val help:String="",val max:Int=if(type=="textarea")1000 else 300,val showIf:ShowIf?=null,val addOn:AddOn?=null)
data class Attachment(val path:String,val name:String,val size:Long)
fun attachments(raw:String?):List<Attachment> = if(raw.isNullOrBlank())emptyList() else runCatching{
    JSONArray(raw).let{a->List(a.length()){i->a.getJSONObject(i).let{Attachment(it.getString("path"),it.getString("name"),it.getLong("size"))}}}
}.getOrDefault(emptyList())
fun List<Attachment>.json()=JSONArray(map{JSONObject().put("path",it.path).put("name",it.name).put("size",it.size)})

data class Product(val name:String,val section:String,val summary:String,val pic:String,val price:Long,val min:Int,val step:Int,
    val unit:String,val note:String,val fields:List<Field>) {
    /** "1건" → "건", "월 1회" → "개월". */
    val counter get()=if(unit=="월 1회")"개월" else unit.dropWhile{it.isDigit()}.ifEmpty{"건"}
    fun visible(values:Map<String,String>)=fields.filter{f->f.showIf==null||values[f.showIf.key]==f.showIf.value}
    fun check(values:Map<String,String>):String? {
        for (f in visible(values)) {
            val v=values[f.key].orEmpty().trim()
            if(f.type=="files"){
                if(f.required && attachments(v).isEmpty())return "‘${f.label}’을 올려 주세요."
                continue
            }
            if(v.length > f.max) return "‘${f.label}’ 항목이 너무 길어요."
            if(f.required && v.isBlank()) return "‘${f.label}’ 항목을 입력해 주세요."
            if(v.isNotEmpty() && f.choices.isNotEmpty() && v !in f.choices) return "‘${f.label}’ 항목을 확인해 주세요."
            if(v.isNotBlank() && f.type=="url" && !Regex("https?://\\S+\\.\\S+").matches(v)) return "‘${f.label}’은 https://로 시작하는 주소만 넣어 주세요."
        }
        if(request(values).length>4000)return "요청사항을 4,000자 안으로 줄여 주세요."
        return null
    }
    /** Same "[항목] 값" layout as the website, so orders read alike in the admin page. */
    fun request(values:Map<String,String>)=visible(values).mapNotNull{f->
        val v=values[f.key].orEmpty().trim()
        val text=when{
            f.type=="files"->attachments(v).takeIf{it.isNotEmpty()}?.let{a->"${a.size}개 첨부 (${a.joinToString(", "){it.name}})"}.orEmpty()
            f.type=="select"->optionText(v)
            else->v
        }
        text.takeIf{it.isNotBlank()}?.let{"[${f.label}] $it"}
    }.joinToString("\n")
    fun files(values:Map<String,String>)=visible(values).filter{it.type=="files"}.flatMap{attachments(values[it.key])}
    /** Catalog row and unit price actually ordered, after add-on choices. */
    fun variant(values:Map<String,String>):Pair<String,Long> =
        visible(values).mapNotNull{f->f.addOn?.takeIf{it.pick==values[f.key]}}.fold(name to price){(n,p),a->n+" + "+a.suffix to p+a.price}
    fun accepts(qty:Int)=if(unit.isEmpty())qty==1 else qty in min..100000 && (qty-min)%step==0
}
/** Select options are stored as "그룹|값"; shown as "값 (그룹)". */
fun optionText(v:String)=if('|' in v)v.substringAfter('|')+" ("+v.substringBefore('|')+")" else v
fun JSONArray.strings()=List(length()){getString(it)}
fun parseCatalog(text:String):List<Product>{
    val a=JSONArray(text)
    return List(a.length()) { i->val p=a.getJSONObject(i)
        val fs=p.getJSONArray("fields")
        Product(p.getString("name"),p.getString("category"),p.getString("summary"),p.getString("pic"),p.getLong("amount"),
            p.getInt("minimum"),p.getInt("step"),p.getString("unit"),(listOf(p.optString("note"))+p.getJSONArray("notices").strings()).filter{it.isNotBlank()}.joinToString("\n"),
            List(fs.length()){j->val f=fs.getJSONObject(j);val type=f.getString("type")
                Field(f.getString("key"),f.getString("label"),type,f.optBoolean("required"),f.optString("placeholder"),f.optJSONArray("options")?.strings()?:emptyList(),
                    f.optString("hint"),f.optInt("max",if(type=="textarea")1000 else 300),
                    f.optJSONObject("showIf")?.let{ShowIf(it.getString("key"),it.getString("value"))},
                    f.optJSONObject("addOn")?.let{AddOn(it.getString("when"),it.getLong("amountKrw"),it.getString("suffix"))})})
    }
}
fun products(app:Application)=app.assets.open("catalog.json").bufferedReader().use{parseCatalog(it.readText())}
data class LivePrice(val price:Long,val min:Int,val step:Int)
/** Bundled forms with today's server prices. Rows the server no longer sells are hidden. */
fun List<Product>.priced(live:Map<String,LivePrice>)=if(live.isEmpty())this else mapNotNull{p->
    val now=live[p.name]?:return@mapNotNull null
    p.copy(price=now.price,min=now.min,step=now.step.coerceAtLeast(1),fields=p.fields.map{f->
        val row=f.addOn?.let{live[p.name+" + "+it.suffix]}
        if(row==null)f else f.copy(addOn=f.addOn.copy(price=row.price-now.price))
    })
}
data class Order(val title:String,val date:String,val amount:Long,val qty:Int,val state:String)
data class Work(val id:String,val title:String,val body:String,val date:String)
data class Account(val balance:Long,val orders:List<Order>,val works:List<Work>)
class ShopError(val messageKo:String):Exception()
/** The saved login no longer works (signed out elsewhere, account removed…). */
class SessionEnded:Exception()
class HttpError(val status:Int,val path:String,val body:String):Exception(){
    val messageKo get()=when{
        status==429->"요청이 너무 잦아요. 잠시 후 다시 시도해 주세요."
        status>=500->"서버가 잠시 응답하지 않아요. 잠시 후 다시 시도해 주세요."
        path.contains("grant_type=pkce")->"로그인을 끝내지 못했어요. 다시 시도해 주세요."
        path.contains("auth/")->if(body.contains("not confirmed")||body.contains("not_confirmed"))"이메일 인증이 아직 안 됐어요. 메일함의 인증 링크를 눌러 주세요." else "이메일과 비밀번호를 확인해 주세요."
        path.contains("/functions/")->"결제 확인 대기 중이에요. 다시 결제하지 말고 ‘구매 복원’을 눌러 주세요."
        path.contains("/storage/")->"파일을 올리지 못했어요. 다시 시도해 주세요."
        body.contains("부족") || body.contains("insufficient")->"캐시가 부족합니다. 보유 금액을 확인해 주세요."
        body.contains("price_changed") || body.contains("unknown_product")->"상품 가격이 바뀌었어요. 새 금액을 확인하고 다시 신청해 주세요."
        else->"처리하지 못했어요. 상품 가격과 주문 내역을 먼저 확인해 주세요."
    }
}
fun String.sha256()=MessageDigest.getInstance("SHA-256").digest(toByteArray()).joinToString(""){"%02x".format(it)}
/** Server times look like "…+00:00". Instant.parse rejects that offset before Android 12-13. */
fun seoulDay(stamp:String)=OffsetDateTime.parse(stamp).atZoneSameInstant(ZoneId.of("Asia/Seoul")).toLocalDate().toString()

data class Consent(val terms:Boolean,val privacy:Boolean,val marketing:Boolean){val ok get()=terms&&privacy}
/** A fresh login: the session plus what the consent and source records need. */
class SignIn(val session:Session,val chosen:Consent?,val isNew:Boolean)

class StoreApi(val base:String,private val client:String,private val site:String=SITE) {
    /** Installer version offered on the website. A plain public file: nothing about the member or phone is sent. */
    suspend fun offered():Pair<Int,String> =withContext(Dispatchers.IO){
        val con=URL(site+"/app/version.json").openConnection() as HttpURLConnection
        try{
            con.connectTimeout=12000;con.readTimeout=12000;con.instanceFollowRedirects=false;con.useCaches=false
            if(con.responseCode!=200)throw IOException()
            JSONObject(con.inputStream.bufferedReader().use{it.readText()}).let{it.getInt("code") to it.getString("name")}
        }finally{con.disconnect()}
    }
    private suspend fun send(path:String,session:Session?,bytes:ByteArray?,type:String,method:String):String=withContext(Dispatchers.IO) {
        val con = URL(base+path).openConnection() as HttpURLConnection
        try {
            con.connectTimeout=12000
            con.readTimeout=if(type.startsWith("application/json"))22000 else 90000
            con.instanceFollowRedirects=false
            con.useCaches=false
            con.requestMethod=method
            con.setRequestProperty("apikey",client)
            con.setRequestProperty("Content-Type",type)
            if(session!=null)con.setRequestProperty("Authorization","Bearer "+session.token)
            if(bytes!=null){
                con.doOutput=true
                con.setFixedLengthStreamingMode(bytes.size)
                con.outputStream.use{it.write(bytes)}
            }
            val status=con.responseCode
            if(status !in 200..299)throw HttpError(status,path,con.errorStream?.bufferedReader()?.use{it.readText()}.orEmpty())
            con.inputStream.bufferedReader().use{it.readText()}
        }finally{con.disconnect()}
    }
    private suspend fun call(path:String,session:Session?=null,body:JSONObject?=null,method:String=if(body==null)"GET" else "POST")=
        send(path,session,body?.toString()?.toByteArray(),"application/json; charset=utf-8",method)

    private fun session(o:JSONObject)=Session(UUID.fromString(o.getJSONObject("user").getString("id")).toString(),o.getString("access_token"),
        o.getString("refresh_token"),System.currentTimeMillis()+o.optLong("expires_in",3600)*1000)
    private fun signIn(text:String):SignIn {
        val o=JSONObject(text);val user=o.getJSONObject("user");val meta=user.optJSONObject("user_metadata")
        val chosen=meta?.optJSONObject("consents")?.let{Consent(it.optBoolean("terms"),it.optBoolean("privacy"),it.optBoolean("marketing"))}
        val made=runCatching{OffsetDateTime.parse(user.getString("created_at")).toInstant().toEpochMilli()}.getOrDefault(0L)
        return SignIn(session(o),chosen,meta?.optString("source").isNullOrEmpty() && System.currentTimeMillis()-made<86_400_000)
    }
    suspend fun login(email:String,password:String)=signIn(call("/auth/v1/token?grant_type=password",body=JSONObject().put("email",email.trim()).put("password",password)))
    suspend fun exchange(code:String,verifier:String)=signIn(call("/auth/v1/token?grant_type=pkce",body=JSONObject().put("auth_code",code).put("code_verifier",verifier)))
    suspend fun renew(s:Session)=session(JSONObject(call("/auth/v1/token?grant_type=refresh_token",body=JSONObject().put("refresh_token",s.refresh))))
    suspend fun logout(s:Session){call("/auth/v1/logout?scope=local",s,JSONObject())}

    suspend fun consented(s:Session)=JSONArray(call("/rest/v1/consent_logs?select=id&user_id=eq.${s.id}&limit=1",s)).length()>0
    suspend fun consent(s:Session,c:Consent,version:String,invite:String){
        val row=JSONObject().put("user_id",s.id).put("terms",c.terms).put("privacy",c.privacy).put("third_party",false)
            .put("marketing",c.marketing).put("doc_version",version).put("source","signup")
        if(invite.isNotEmpty())row.put("signup_invite",invite)
        call("/rest/v1/consent_logs",s,row)
    }
    suspend fun source(s:Session,text:String){call("/auth/v1/user",s,JSONObject().put("data",JSONObject().put("source",text)),"PUT")}
    suspend fun inviteOk(s:Session,code:String)=call("/rest/v1/rpc/referral_available",s,JSONObject().put("p_code",code)).trim()=="true"

    /** Current prices; readable without signing in. */
    suspend fun prices():Map<String,LivePrice>{
        val rows=JSONArray(call("/rest/v1/catalog_items?select=name,amount_krw,min_qty,step&active=is.true"))
        return List(rows.length()){rows.getJSONObject(it)}.associate{it.getString("name") to LivePrice(it.getLong("amount_krw"),it.getInt("min_qty"),it.getInt("step"))}
    }
    suspend fun account(s:Session):Account {
        val u="user_id=eq."+s.id
        val wallet=JSONArray(call("/rest/v1/cash_transactions?select=balance_after&$u&order=created_at.desc&limit=1",s))
        val orders=JSONArray(call("/rest/v1/orders?select=product_name,amount_cash,qty,status,created_at&$u&order=created_at.desc&limit=100",s))
        val works=JSONArray(call("/rest/v1/deliverables?select=id,title,content,created_at&$u&order=created_at.desc&limit=50",s))
        return Account(wallet.optJSONObject(0)?.getLong("balance_after")?:0,List(orders.length()){i->
            val r=orders.getJSONObject(i)
            Order(r.getString("product_name"),seoulDay(r.getString("created_at")),r.getLong("amount_cash"),r.optInt("qty",1),
                when(r.getString("status")){"received"->"접수";"in_progress"->"제작 중";"done"->"완료";"canceled"->"취소";else->"확인 중"})
        },List(works.length()){i->
            val r=works.getJSONObject(i)
            Work(r.getString("id"),r.getString("title"),r.getString("content"),seoulDay(r.getString("created_at")))
        })
    }
    suspend fun invite(s:Session):String? {
        val result=JSONObject(call("/rest/v1/rpc/my_referral",s,JSONObject()))
        return result.optString("code").takeIf { it.matches(Regex("[A-F0-9]{10}")) }
    }
    suspend fun upload(s:Session,name:String,type:String,bytes:ByteArray):Attachment {
        val path=s.id+"/"+UUID.randomUUID()+"."+name.substringAfterLast('.').lowercase()
        send("/storage/v1/object/order-files/"+path,s,bytes,type,"POST")
        return Attachment(path,name,bytes.size.toLong())
    }
    suspend fun removeFile(s:Session,path:String){call("/storage/v1/object/order-files/"+path,s,method="DELETE")}
    suspend fun order(s:Session,p:Product,qty:Int,values:Map<String,String>,key:String){
        require(p.accepts(qty))
        val (name,price)=p.variant(values);val files=p.files(values)
        val data=JSONObject().put("p_product_name",name).put("p_amount",price*qty).put("p_qty",qty)
            .put("p_request",p.request(values)).put("p_client_key",key)
        if(files.isNotEmpty())data.put("p_files",files.json())
        UUID.fromString(call("/rest/v1/rpc/"+if(files.isEmpty())"place_order" else "place_order_v2",s,data).trim().trim('"'))
    }
    /** Lands in the admin's inquiry list with this member attached; returns the receipt number. */
    suspend fun leave(s:Session,contact:String,reason:String)=call("/rest/v1/rpc/submit_inquiry",s,JSONObject().put("p_name","앱 회원").put("p_contact",contact)
        .put("p_email","").put("p_topic","회원 탈퇴 신청").put("p_message","앱에서 회원 탈퇴를 신청했어요."+if(reason.isEmpty())"" else "\n"+reason).put("p_page","android-app")).trim().trim('"')
    suspend fun confirm(s:Session,receipt:String,sku:String){
        val result=JSONObject(call("/functions/v1/play-credit",s,JSONObject().put("purchaseToken",receipt).put("productId",sku)))
        if(!result.optBoolean("ok"))throw ShopError("구매 확인을 다시 시도해 주세요.")
    }
}

const val FILES_MAX=20
const val FILE_MAX_BYTES=20*1024*1024
private val fileKinds=Regex(".+\\.(jpe?g|png|gif|webp|heic|heif|bmp|pdf|docx?|hwpx?|txt|rtf|pptx?|xlsx?|zip)",RegexOption.IGNORE_CASE)
/** Why a file can't be attached (same rules as the website), or null when it is fine. */
fun fileProblem(name:String,size:Long,already:Int)=when{
    already>=FILES_MAX->"파일은 최대 ${FILES_MAX}개까지 올릴 수 있어요."
    size>FILE_MAX_BYTES->"$name: 파일당 20MB까지 올릴 수 있어요."
    !fileKinds.matches(name)->"$name: 이미지·문서(한글·워드·PDF 등)·압축 파일만 올릴 수 있어요."
    else->null
}

/** Installed by Google Play, which also updates it. Only phones that used the website's file need telling. */
@Suppress("DEPRECATION")
private fun fromPlay(app:Application)=runCatching{app.packageManager.run{
    if(Build.VERSION.SDK_INT>=30)getInstallSourceInfo(app.packageName).installingPackageName else getInstallerPackageName(app.packageName)
}}.getOrNull()=="com.android.vending"

class ShopModel(app:Application,private val state:SavedStateHandle,private val api:StoreApi,private val vault:SessionVault):AndroidViewModel(app){
    constructor(app:Application,state:SavedStateHandle):this(app,state,StoreApi(BuildConfig.API_URL,BuildConfig.PUBLIC_CLIENT),SessionVault(app))
    var inviteCode by mutableStateOf<String?>(null)
        private set
    /** Name of a newer installer on the website, or null. */
    var newVersion by mutableStateOf<String?>(null)
        private set
    var orderAccepted by mutableStateOf(false)
    var signInComplete by mutableStateOf(false)
    /** First social login: the required terms have to be agreed to before anything else. */
    var consentNeeded by mutableStateOf(false)
        private set
    /** What the member typed on order forms. Survives a login expiry and the app being closed in the background. */
    val draft=mutableStateMapOf<String,String>()
    private val bundled=products(app)
    var catalog by mutableStateOf(bundled)
        private set
    val legal:JSONObject=app.assets.open("legal.json").bufferedReader().use{JSONObject(it.readText())}
    val connected=api.base.isNotEmpty()
    private var session:Session?=null
    private var waiting:SignIn?=null
    private var via="이메일 로그인"
    private val renewing=Mutex()
    var loggedIn by mutableStateOf(false)
        private set
    val playId get()=session?.id?.sha256()
    var account by mutableStateOf<Account?>(null)
        private set
    var busy by mutableStateOf(false)
        private set
    var message by mutableStateOf("")
    private val attempts=app.getSharedPreferences("checkout-v1",0)
    private val logins=app.getSharedPreferences("login-v1",0)

    init {
        state.get<Bundle>("draft")?.let{b->b.keySet().forEach{k->b.getString(k)?.let{draft[k]=it}}}
        state.setSavedStateProvider("draft"){Bundle().apply{draft.forEach{(k,v)->putString(k,v)}}}
        if(connected){
            vault.load()?.let{session=it;loggedIn=true;refresh();loadInvite(it)}
            viewModelScope.launch{
                // The bundled prices stay on screen if this fails; the server re-checks every order anyway.
                try{catalog=bundled.priced(api.prices())}catch(e:CancellationException){throw e}catch(_:Exception){}
            }
            if(!fromPlay(app))viewModelScope.launch{
                try{api.offered().let{(code,name)->if(code>BuildConfig.VERSION_CODE)newVersion=name}}catch(e:CancellationException){throw e}catch(_:Exception){}
            }
        }
    }
    private fun launch(block:suspend ()->Unit){
        if(busy)return
        message=""
        busy=true
        viewModelScope.launch{
            try{block()}
            catch(e:CancellationException){throw e}
            catch(_:SessionEnded){end();message="로그인이 만료됐어요. 다시 로그인해 주세요. 쓰던 내용은 그대로 있어요."}
            catch(e:ShopError){message=e.messageKo}
            catch(e:HttpError){message=e.messageKo}
            catch(_:Exception){message="연결을 확인해 주세요. 주문·결제 중이었다면 내역을 먼저 확인해 주세요."}
            finally{busy=false}
        }
    }
    /** Runs a signed-in call, renewing the login first when it is about to run out. */
    private suspend fun <T> authed(block:suspend (Session)->T):T{
        var s=session?:throw ShopError("먼저 로그인해 주세요.")
        if(s.stale)s=renew(s)
        return try{block(s)}catch(e:HttpError){if(e.status!=401)throw e;block(renew(s))}
    }
    private suspend fun renew(old:Session):Session=withContext(NonCancellable){renewing.withLock{
        val now=session?:throw SessionEnded()
        if(now!==old)return@withLock now
        val next=try{api.renew(old)}catch(e:HttpError){if(e.status in 400..403)throw SessionEnded() else throw e}
        if(session!==old)throw SessionEnded()
        session=next
        withContext(Dispatchers.IO){vault.save(next)}
        next
    }}
    /** Signed out, but the order forms stay. */
    private fun end(){vault.clear();leaveCode=null;waiting=null;consentNeeded=false;inviteCode=null;orderAccepted=false;signInComplete=false;session=null;loggedIn=false;account=null}

    private suspend fun begin(s:SignIn){
        if(!api.consented(s.session)){
            // Email members chose on the website's signup form; only the record is missing.
            val chosen=s.chosen?.takeIf{it.ok}
            if(chosen==null){waiting=s;consentNeeded=true;return}
            api.consent(s.session,chosen,legal.getString("version"),"")
        }
        enter(s.session)
    }
    private suspend fun enter(s:Session){
        // Never carry one member's form over to another account on the same phone.
        val owner=state.get<String>("owner")
        if(owner!=null && owner!=s.id)draft.clear()
        state["owner"]=s.id
        waiting=null;consentNeeded=false
        session=s;loggedIn=true
        signInComplete=true
        withContext(Dispatchers.IO){vault.save(s)}
        loadInvite(s)
        account=api.account(s)
    }
    private fun loadInvite(s:Session){
        // Invitation availability must never block checkout or sign-in.
        viewModelScope.launch {
            try { val value=authed{api.invite(it)}; if(session?.id==s.id)inviteCode=value }
            catch(e:CancellationException){ throw e }
            catch(_:Exception){ /* Fall back to sharing the installation URL only. */ }
        }
    }
    fun signIn(email:String,password:String)=launch{
        if(!connected)throw ShopError("회원 서버 연결이 필요한 테스트 빌드예요.")
        via="이메일 로그인"
        begin(api.login(email,password))
    }
    /** Address of the Kakao/Naver login page. The matching secret is kept until the browser comes back. */
    fun startSocial(p:Social):String {
        val verifier=newVerifier()
        logins.edit().putString("v",verifier).putString("p",p.name).putLong("at",System.currentTimeMillis()).apply()
        return loginUrl(api.base,p,verifier)
    }
    fun finishSocial(code:String){
        val verifier=logins.getString("v",null)?:return
        val fresh=System.currentTimeMillis()-logins.getLong("at",0) in 0..1_800_000
        val p=Social.entries.find{it.name==logins.getString("p",null)}
        logins.edit().clear().apply()
        if(!fresh){message="로그인 시간이 지났어요. 다시 시도해 주세요.";return}
        launch{
            via=(p?.label?:"소셜")+" 가입"
            begin(api.exchange(code,verifier))
        }
    }
    fun agree(c:Consent,invite:String)=launch{
        val s=waiting?:throw ShopError("다시 로그인해 주세요.")
        if(!c.ok)throw ShopError("필수 항목(이용약관·개인정보 수집·이용)에 동의해 주세요.")
        val code=invite.trim().uppercase()
        if(code.isNotEmpty() && (!code.matches(Regex("[A-F0-9]{10}")) || !api.inviteOk(s.session,code)))
            throw ShopError("추천코드를 확인해 주세요. 없으면 비워 두면 돼요.")
        try{api.consent(s.session,c,legal.getString("version"),code)}
        catch(e:HttpError){if(e.status==401){end();throw ShopError("로그인 시간이 지났어요. 다시 로그인해 주세요.")};throw e}
        if(s.isNew)runCatching{api.source(s.session,"처음: 안드로이드 앱 | 신청: $via")}
        enter(s.session)
    }
    fun decline(){
        if(busy)return
        val s=waiting?.session?:return
        end()
        viewModelScope.launch{runCatching{api.logout(s)}}
    }
    fun signOut(){
        if(busy)return
        val s=session?:return
        end();draft.clear();state.remove<String>("owner");message=""
        viewModelScope.launch{runCatching{api.logout(if(s.stale)api.renew(s) else s)}}
    }
    fun refresh()=launch{if(session!=null)account=authed{api.account(it)}}

    var leaveCode by mutableStateOf<String?>(null)
        private set
    fun leave(contact:String,reason:String)=launch{
        leaveCode=try{authed{api.leave(it,contact.trim(),reason.trim())}}
        catch(e:HttpError){throw if("too_many" in e.body)ShopError("짧은 시간에 여러 번 신청됐어요. 10분 뒤에 다시 시도해 주세요.") else if("invalid_contact" in e.body)ShopError("연락처를 다시 확인해 주세요.") else e}
    }

    fun attach(p:Product,f:Field,uris:List<Uri>)=launch{
        val key=p.name+":"+f.key
        for(uri in uris){
            val (name,type,bytes)=withContext(Dispatchers.IO){read(uri,attachments(draft[key]).size)}
            val done=authed{api.upload(it,name,type,bytes)}
            draft[key]=(attachments(draft[key])+done).json().toString()
        }
    }
    private fun read(uri:Uri,already:Int):Triple<String,String,ByteArray>{
        val r=getApplication<Application>().contentResolver
        var name=uri.lastPathSegment?.substringAfterLast('/')?:"파일";var size=0L
        r.query(uri,arrayOf(OpenableColumns.DISPLAY_NAME,OpenableColumns.SIZE),null,null,null)?.use{c->
            if(c.moveToFirst()){
                c.getColumnIndex(OpenableColumns.DISPLAY_NAME).takeIf{it>=0}?.let{name=c.getString(it)?:name}
                c.getColumnIndex(OpenableColumns.SIZE).takeIf{it>=0&&!c.isNull(it)}?.let{size=c.getLong(it)}
            }
        }
        val types=MimeTypeMap.getSingleton()
        val type=r.getType(uri)?:types.getMimeTypeFromExtension(name.substringAfterLast('.').lowercase())?:"application/octet-stream"
        if('.' !in name)types.getExtensionFromMimeType(type)?.let{name="$name.$it"}
        fileProblem(name,size,already)?.let{throw ShopError(it)}
        val bytes=r.openInputStream(uri)?.use{it.readBytes()}?:throw IOException()
        fileProblem(name,bytes.size.toLong(),already)?.let{throw ShopError(it)}
        return Triple(name.take(200),type,bytes)
    }
    fun detach(p:Product,f:Field,a:Attachment){
        val key=p.name+":"+f.key
        draft[key]=attachments(draft[key]).filterNot{it.path==a.path}.json().toString()
        viewModelScope.launch{runCatching{authed{api.removeFile(it,a.path)}}}
    }
    fun submit(p:Product,qty:Int,values:Map<String,String>)=launch{
        p.check(values)?.let{throw ShopError(it)}
        val id=session?.id?:throw ShopError("먼저 로그인해 주세요.")
        val (name,price)=p.variant(values)
        val fingerprint=(listOf(id,name,qty.toString(),price.toString(),p.request(values))+p.files(values).map{it.path}).joinToString("\u0000").sha256()
        val key=attempts.getString(fingerprint,null)?:UUID.randomUUID().toString().also{
            if(!withContext(Dispatchers.IO){attempts.edit().putString(fingerprint,it).commit()})throw IOException()
        }
        try{authed{api.order(it,p,qty,values,key)}}
        catch(e:HttpError){
            if(e.body.contains("price_changed")||e.body.contains("unknown_product"))runCatching{catalog=bundled.priced(api.prices())}
            throw e
        }
        attempts.edit().remove(fingerprint).apply()
        account=null
        draft.keys.filter { it.startsWith(p.name+":") }.forEach { draft.remove(it) }
        orderAccepted=true
        message="주문을 접수했어요."
        try { account=authed{api.account(it)} }
        catch(e:CancellationException){throw e}
        catch(_:Exception){message="주문 접수 완료 · 다시 주문하지 마세요. 내 주문을 새로고침해 주세요."}
    }
    fun settle(receipts:List<Pair<String,String>>)=launch{
        if(session==null)throw ShopError("결제하신 계정으로 로그인하고 구매 복원을 눌러 주세요.")
        var failed=0
        for((token,sku) in receipts){
            try { authed{api.confirm(it,token,sku)} }
            catch(e:CancellationException){throw e}
            catch(_:Exception){failed++}
        }
        account=authed{api.account(it)}
        message=if(failed==0)"충전 확인이 끝났어요. 보유 캐시를 확인해 주세요." else "확인하지 못한 결제가 "+failed+"건 있어요. 구매 복원을 다시 눌러 주세요."
    }
}
