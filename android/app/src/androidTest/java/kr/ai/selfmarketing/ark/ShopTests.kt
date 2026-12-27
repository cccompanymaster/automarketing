package kr.ai.selfmarketing.ark

import android.app.Application
import android.net.Uri
import androidx.lifecycle.SavedStateHandle
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.ext.junit.runners.AndroidJUnit4
import org.json.JSONObject
import org.junit.*
import org.junit.Assert.*
import org.junit.runner.RunWith
import java.io.File

/** The member journey against a stand-in server: no real account, order or money involved. */
@RunWith(AndroidJUnit4::class)
class ShopTests {
    private val runner=InstrumentationRegistry.getInstrumentation()
    private val app=runner.targetContext.applicationContext as Application
    private val server=FakeStore()
    private fun <T> ui(block:()->T):T{var out:Result<T>?=null;runner.runOnMainSync{out=runCatching(block)};return out!!.getOrThrow()}
    private fun shop(state:SavedStateHandle=SavedStateHandle())=ui{ShopModel(app,state,server.api,SessionVault(app))}
    private fun wait(what:String,ok:()->Boolean){
        val end=System.currentTimeMillis()+60_000
        while(!ui(ok)){if(System.currentTimeMillis()>end)fail("시간 초과: $what");Thread.sleep(20)}
    }
    private fun ShopModel.act(block:ShopModel.()->Unit)=apply{ui{block()};wait("작업 끝"){!busy}}
    private fun ShopModel.idle()=act{}
    private fun signedIn(state:SavedStateHandle=SavedStateHandle())=shop(state).act{signIn("a@b.kr","right")}.also{assertTrue(it.message,it.loggedIn)}
    private val logo=products(app).first{it.name.startsWith("로고")}
    private val blog=products(app).first{it.name=="블로그 실명 배포"}
    @Before fun clean(){for(f in listOf("session-v1","login-v1","checkout-v1"))app.getSharedPreferences(f,0).edit().clear().commit()}
    @After fun stop()=server.close()

    @Test fun showsBalanceOrdersAndResults(){
        val s=signedIn()
        assertEquals(320000L,s.account!!.balance)
        assertEquals(listOf("2026-12-21" to "완료"),s.account!!.orders.map{it.date to it.state}) // 18:03 UTC is the next day in Seoul.
        assertEquals("송도 맛집 원고 1차",s.account!!.works.single().title)
    }
    @Test fun wrongPassword(){
        val s=shop();s.act{signIn("a@b.kr","wrong")}
        assertFalse(s.loggedIn);assertEquals("이메일과 비밀번호를 확인해 주세요.",s.message)
    }
    @Test fun staysSignedInAfterRestart(){
        signedIn()
        val raw=app.getSharedPreferences("session-v1",0).getString("s","")!!
        assertTrue(raw.isNotEmpty());assertFalse(String(java.util.Base64.getDecoder().decode(raw)).contains("refresh"))
        val again=shop();again.idle()
        assertTrue(again.loggedIn);assertEquals(320000L,again.account!!.balance)
        assertEquals(1,server.calls("grant_type=refresh_token").size)
        ui{again.signOut()}
        assertFalse(shop().loggedIn)
    }
    @Test fun renewsAnExpiredLoginMidOrder(){
        val s=signedIn()
        server.access="revoked-by-server"
        s.act{submit(logo,1,mapOf("bizName" to "가게","industry" to "식당"))}
        assertEquals("주문을 접수했어요.",s.message);assertTrue(s.orderAccepted)
        val orders=server.calls("/rpc/place_order")
        assertEquals(2,orders.size) // refused once, then sent again with the same key
        assertEquals(orders[0].json.getString("p_client_key"),orders[1].json.getString("p_client_key"))
    }
    @Test fun endedLoginKeepsTheForm(){
        val s=signedIn()
        s.draft["로고 제작 (심플):bizName"]="송도 식당"
        server.access="x";server.refresh="x"
        s.act{refresh()}
        assertFalse(s.loggedIn);assertTrue(s.message.contains("쓰던 내용은 그대로"))
        assertEquals("송도 식당",s.draft["로고 제작 (심플):bizName"])
        assertFalse(shop().loggedIn)
    }
    @Test fun offlineKeepsTheLogin(){
        signedIn();server.close()
        val s=shop();s.idle()
        assertTrue(s.loggedIn);assertNull(s.account);assertTrue(s.message.contains("연결"))
        assertNotNull(SessionVault(app).load())
    }
    @Test fun kakaoFirstVisitAsksForConsent(){
        server.consents=false
        val s=shop()
        val url=Uri.parse(ui{s.startSocial(Social.KAKAO)})
        assertEquals("kakao",url.getQueryParameter("provider"));assertEquals(LOGIN_RETURN,url.getQueryParameter("redirect_to"))
        s.act{finishSocial("good-code-1")}
        assertTrue(s.consentNeeded);assertFalse(s.loggedIn)
        val exchange=server.calls("grant_type=pkce").single().json
        assertEquals(url.getQueryParameter("code_challenge"),challenge(exchange.getString("code_verifier")))
        s.act{agree(Consent(true,false,false),"")};assertFalse(s.loggedIn)
        s.act{agree(Consent(true,true,false),"abcdef1234")}
        assertTrue(s.message,s.loggedIn);assertFalse(s.consentNeeded)
        val row=server.calls("/consent_logs").last().json
        assertEquals(server.uid,row.getString("user_id"));assertFalse(row.getBoolean("marketing"))
        assertEquals("ABCDEF1234",row.getString("signup_invite"));assertEquals("signup",row.getString("source"))
        assertTrue(server.calls("/auth/v1/user").single().json.getJSONObject("data").getString("source").endsWith("카카오 가입"))
    }
    @Test fun returningNaverMemberGoesStraightIn(){
        val s=shop();ui{s.startSocial(Social.NAVER)};s.act{finishSocial("good-code-1")}
        assertTrue(s.loggedIn);assertTrue(server.calls("/consent_logs").all{it.method=="GET"})
        s.act{finishSocial("good-code-1")} // A replayed link has no matching secret any more.
        assertEquals(1,server.calls("grant_type=pkce").size)
    }
    @Test fun emailMemberConsentIsCopied(){
        server.consents=false
        server.metadata=JSONObject().put("consents",JSONObject().put("terms",true).put("privacy",true).put("marketing",true))
        val s=signedIn()
        assertFalse(s.consentNeeded);assertTrue(server.calls("/consent_logs").last().json.getBoolean("marketing"))
    }
    @Test fun ordersWithAFile(){
        val s=signedIn()
        val source=File(app.cacheDir,"원고.txt").apply{writeText("원고 내용")}
        ui{s.draft[blog.name+":keywords"]="송도 맛집"}
        val field=blog.fields.first{it.type=="files"}
        s.act{attach(blog,field,listOf(Uri.fromFile(File(app.cacheDir,"원고.exe").apply{writeText("x")})))}
        assertTrue(s.message,s.message.contains("이미지·문서"))
        s.act{attach(blog,field,listOf(Uri.fromFile(source)))}
        val up=attachments(s.draft[blog.name+":files"]).single()
        assertEquals("원고.txt",up.name);assertTrue(up.path,Regex(server.uid+"/[0-9a-f-]{36}\\.txt").matches(up.path))
        assertEquals("원고 내용",String(server.calls("/storage/v1/object/order-files/").single().body))
        val form=blog.fields.associate{it.key to s.draft[blog.name+":"+it.key].orEmpty()}
        s.act{submit(blog,10,form)}
        val sent=server.calls("place_order_v2").single().json
        assertEquals(12000,sent.getInt("p_amount"));assertEquals(10,sent.getInt("p_qty"))
        assertEquals(up.path,sent.getJSONArray("p_files").getJSONObject(0).getString("path"))
        assertEquals("[희망 키워드] 송도 맛집\n[원고·사진 파일] 1개 첨부 (원고.txt)",sent.getString("p_request"))
        assertTrue(s.draft.isEmpty())
    }
    @Test fun priceChangeIsExplained(){
        val s=signedIn();server.orderError="price_changed"
        s.act{submit(logo,1,mapOf("bizName" to "가게","industry" to "식당"))}
        assertTrue(s.message.contains("가격이 바뀌었어요"));assertFalse(s.orderAccepted)
    }
    @Test fun livePricesReplaceTheBundledOnes(){
        val s=shop()
        wait("가격"){s.catalog.size==2}
        assertEquals(55000L,s.catalog.first{it.name.startsWith("로고")}.price)
    }
    @Test fun formSurvivesTheAppBeingClosedInTheBackground(){
        val state=SavedStateHandle()
        signedIn(state).draft["로고 제작 (심플):mood"]="초록"
        @Suppress("RestrictedApi") val saved=state.savedStateProvider().saveState()
        val restored=shop(SavedStateHandle.createHandle(saved,null));restored.idle()
        assertEquals("초록",restored.draft["로고 제작 (심플):mood"])
        // Someone else signing in on this phone never sees it.
        ui{restored.signOut()};assertTrue(restored.draft.isEmpty())
    }
    @Test fun leaveRequestIsSentAsTheMember(){
        val s=signedIn();s.act{leave("010-0000-0000","")}
        assertEquals("Q1227-AB12",s.leaveCode)
        val sent=server.calls("submit_inquiry").single()
        assertEquals("회원 탈퇴 신청",sent.json.getString("p_topic"));assertEquals("Bearer "+server.access,sent.auth)
    }
}
