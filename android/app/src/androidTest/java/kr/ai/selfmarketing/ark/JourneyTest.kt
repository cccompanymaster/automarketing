package kr.ai.selfmarketing.ark
import android.graphics.Bitmap
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.ext.junit.runners.AndroidJUnit4
import org.junit.*
import org.junit.runner.RunWith
import java.io.File

@RunWith(AndroidJUnit4::class)
class JourneyTest {
    @get:Rule val rule=createAndroidComposeRule<MainActivity>()
    private fun capture(name:String){
        rule.waitForIdle()
        val runner=InstrumentationRegistry.getInstrumentation()
        runner.waitForIdleSync()
        android.os.SystemClock.sleep(850)
        val path=File(runner.targetContext.filesDir,"$name.png")
        runner.uiAutomation.takeScreenshot().also{bmp->
            path.outputStream().use{bmp.compress(Bitmap.CompressFormat.PNG,100,it)}
            bmp.recycle()
        }
    }
    private fun text(s:String)=rule.onNodeWithText(s)
    private fun back()=rule.onNodeWithContentDescription("뒤로").performClick()
    @Test fun publicJourney(){
        text("마케팅방주").assertIsDisplayed()
        capture("01-home")
        text("스토어").performClick()
        text("반응형 홈페이지 제작 (퀄리티형)").assertIsDisplayed()
        capture("02-store")
        text("반응형 홈페이지 제작 (퀄리티형)").performClick()
        text("로그인 후 신청하기").assertIsDisplayed()
        text("신청 정보").performScrollTo()
        text("로그인 후 신청하기").performClick()
        text("기존 회원으로 로그인").assertIsDisplayed()
        back()
        back()
        text("홈").performClick()
        text("앱 설치 링크 공유").performScrollTo().assertIsDisplayed()
        text("캐시 이용 안내").performScrollTo().performClick()
        text("캐시 이용 안내").assertIsDisplayed()
        text("Google Play 상품 등록 전입니다. 결제할 수 없어요.").assertIsDisplayed()
        back()
        rule.onAllNodesWithText("칼럼").onLast().performClick()
        text("한 줄로 가게를 소개하는 법").assertIsDisplayed()
        capture("04-library")
        text("한 줄로 가게를 소개하는 법").performClick()
        capture("03-read")
        rule.onNodeWithContentDescription("칼럼 저장").performClick()
        rule.onNodeWithContentDescription("저장 해제").assertIsDisplayed()
        back()
        text("저장함").performClick()
        text("한 줄로 가게를 소개하는 법").assertIsDisplayed()
        rule.onNodeWithContentDescription("저장 해제").performClick()
        text("성과").performClick()
        text("손익 계산하고 기록하기").performClick()
        val fields=rule.onAllNodes(hasSetTextAction())
        listOf("100000","500000","40","10","12월 신메뉴").forEachIndexed{i,v->fields[i].performScrollTo().performTextInput(v)}
        text("예상 이익 100,000원").performScrollTo().assertIsDisplayed()
        text("성과 기록 저장").performScrollTo().performClick()
        text("500%").assertIsDisplayed()
        capture("05-metrics")
        text("12월 신메뉴").performScrollTo().assertIsDisplayed()
        text("12월 신메뉴").performClick()
        text("기록 삭제").performScrollTo().performClick()
        text("삭제").performClick()
        rule.onAllNodesWithText("0원").onFirst().assertExists()
    }

}