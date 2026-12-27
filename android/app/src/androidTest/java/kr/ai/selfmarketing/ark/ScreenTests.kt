package kr.ai.selfmarketing.ark

import android.app.Application
import android.graphics.Bitmap
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.lifecycle.SavedStateHandle
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.ext.junit.runners.AndroidJUnit4
import org.junit.*
import org.junit.runner.RunWith
import java.io.File

/** Walks the screens a member sees. Pictures go to files/screens on the test device. */
@RunWith(AndroidJUnit4::class)
class ScreenTests {
    @get:Rule val rule=createAndroidComposeRule<androidx.activity.ComponentActivity>()
    private val runner=InstrumentationRegistry.getInstrumentation()
    private val app=runner.targetContext.applicationContext as Application
    @Before fun clean(){for(f in listOf("session-v1","login-v1","checkout-v1"))app.getSharedPreferences(f,0).edit().clear().commit()}
    private val server=FakeStore()
    private lateinit var shop:ShopModel
    @After fun stop()=server.close()
    private fun text(s:String,part:Boolean=false)=rule.onNodeWithText(s,substring=part)
    private fun back()=rule.onNodeWithContentDescription("뒤로").performClick()
    private fun until(what:String,part:Boolean=false)=rule.waitUntil(60_000){rule.onAllNodesWithText(what,substring=part).fetchSemanticsNodes().isNotEmpty()}
    private fun picture(name:String){
        rule.waitForIdle();runner.waitForIdleSync();android.os.SystemClock.sleep(700)
        val dir=File(app.filesDir,"screens").apply{mkdirs()}
        runner.uiAutomation.takeScreenshot()?.let{b->File(dir,"$name.png").outputStream().use{b.compress(Bitmap.CompressFormat.PNG,100,it)}}
    }
    /** Same window as MainActivity: light bars, and the keyboard pushes the page up instead of covering it. */
    @Suppress("DEPRECATION")
    private fun enable(){rule.activity.lightBars();rule.activity.window.setSoftInputMode(android.view.WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE)}
    private fun open(){
        rule.runOnUiThread{enable()};shop=ShopModel(app,SavedStateHandle(),server.api,SessionVault(app))
        rule.setContent{ArkTheme{Ark(rule.activity,shop=shop)}}
        rule.waitForIdle()
    }
    private fun login(){
        rule.onNodeWithText("로그인").performClick()
        text("카카오 로그인").assertIsDisplayed();text("네이버 로그인").assertIsDisplayed()
        rule.onAllNodes(hasSetTextAction())[0].performScrollTo().performTextInput("a@b.kr")
        rule.onAllNodes(hasSetTextAction())[1].performScrollTo().performTextInput("right")
        rule.onAllNodesWithText("로그인").onLast().performScrollTo().performClick()
        until("320,000 캐시")
    }
    @Test fun memberOrdersAndReadsTheResult(){
        open();picture("guest-home")
        text("로그인").performClick();picture("login");back()
        login();picture("home")
        text("주문").performClick();text("받은 결과물").assertIsDisplayed();picture("orders")
        text("송도 맛집 원고 1차").performClick();text("내용 전체 복사").assertIsDisplayed();picture("result");back()
        text("스토어").performClick();text("로고 제작 (심플)").performClick();rule.onAllNodesWithText("55,000 캐시").assertCountEquals(2)
        text("신청 내용 확인").performClick();text("입력해 주세요",true).assertIsDisplayed()
        rule.onAllNodes(hasSetTextAction())[0].performScrollTo().performTextInput("방주식당")
        rule.onAllNodes(hasSetTextAction())[1].performScrollTo().performTextInput("한식당")
        picture("order")
        rule.onNodeWithContentDescription("수량 1, 눌러서 입력").performScrollTo().performClick()
        rule.onAllNodes(hasSetTextAction()).onLast().performTextClearance()
        rule.onAllNodes(hasSetTextAction()).onLast().performTextInput("3");text("적용").performClick()
        text("165,000 캐시").assertExists()
        text("신청 내용 확인").performClick();picture("confirm")
        text("주문 확정").performClick()
        until("최근 주문")
        val sent=server.calls("/rpc/place_order").single().json
        Assert.assertEquals(165000,sent.getInt("p_amount"));Assert.assertEquals(3,sent.getInt("p_qty"))
        Assert.assertEquals("[로고에 들어갈 이름] 방주식당\n[업종] 한식당",sent.getString("p_request"))
    }
    @Test fun tellsAboutANewerInstaller(){
        server.offered=BuildConfig.VERSION_CODE+1;open()
        until("새 버전(9.9.0)",true);text("새 버전 받기").assertIsDisplayed();picture("update")
        Assert.assertNull(server.calls("/app/version.json").single().auth)
    }
    @Test fun staysQuietWhenUpToDate(){
        server.offered=BuildConfig.VERSION_CODE;open()
        rule.waitUntil(60_000){server.calls("/app/version.json").isNotEmpty()&&server.calls("/catalog_items").isNotEmpty()}
        rule.waitForIdle();rule.onNodeWithText("새 버전",substring=true).assertDoesNotExist()
        text("스토어").performClick();rule.onAllNodesWithText("충전",substring=true).assertCountEquals(0)
    }
    @Test fun newKakaoMemberAgreesFirst(){
        server.consents=false;open()
        text("로그인").performClick()
        rule.runOnIdle{shop.startSocial(Social.KAKAO);shop.finishSocial("good-code-1")}
        until("처음 오셨네요",true);picture("consent")
        text("동의하고 시작하기").performScrollTo().assertIsNotEnabled()
        text("[필수] 이용약관 동의").performScrollTo().performClick()
        text("[필수] 개인정보 수집·이용 동의").performScrollTo().performClick()
        text("동의하고 시작하기").performScrollTo().performClick()
        until("320,000 캐시")
    }
    @Test fun fileFormAndLeaving(){
        open();login()
        text("스토어").performClick();text("블로그 실명 배포").performClick()
        text("파일 올리기").performScrollTo().assertIsEnabled();picture("files");back()
        rule.onNodeWithContentDescription("설정").performClick();picture("settings")
        text("회원 탈퇴").performScrollTo().performClick();picture("leave")
        rule.onAllNodes(hasSetTextAction())[0].performScrollTo().performTextInput("010-0000-0000")
        text("탈퇴 신청하기").performScrollTo().performClick();text("탈퇴를 신청할까요?").assertIsDisplayed()
        rule.onAllNodesWithText("탈퇴 신청").onLast().performClick()
        until("접수번호 Q1227-AB12")
    }
    @Test fun guestBrowsesEverything(){
        rule.runOnUiThread{enable()};shop=ShopModel(app,SavedStateHandle(),StoreApi("",""),SessionVault(app));rule.setContent{ArkTheme{Ark(rule.activity,shop=shop)}}
        text("스토어").performClick();picture("store")
        text("홍보").performClick();rule.onNode(hasScrollToNodeAction()).performScrollToNode(hasText("보도자료 언론 송출 (일반)"))
        text("보도자료 언론 송출 (일반)").performClick()
        text("선택해 주세요").performScrollTo().performClick();picture("picker")
        text("담당자가 업종에 맞는 매체를 추천").performClick()
        text("담당자가 업종에 맞는 매체를 추천 (추천받을게요)").assertExists()
        back()
        text("칼럼").performClick();picture("library")
        text("성과").performClick();picture("metrics")
        text("홈").performClick();picture("test-home")
    }
}
