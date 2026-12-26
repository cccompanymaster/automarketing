package kr.ai.selfmarketing.ark

import android.content.Intent
import android.os.SystemClock
import android.view.accessibility.AccessibilityNodeInfo
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.ext.junit.runners.AndroidJUnit4
import org.junit.*
import org.junit.runner.RunWith

/** Optional smoke test for the signed, pre-Play client on a dedicated emulator. No login or data entry. */
@RunWith(AndroidJUnit4::class)
class InstalledReleaseTest {
    private val runner=InstrumentationRegistry.getInstrumentation()
    private val pkg="kr.ai.selfmarketing.ark"
    private fun find(label:String, timeout:Long=6000L):AccessibilityNodeInfo? {
        val until=SystemClock.uptimeMillis()+timeout
        do {
            val root=runner.uiAutomation.rootInActiveWindow
            if(root?.packageName?.toString()==pkg){
                fun walk(n: AccessibilityNodeInfo):AccessibilityNodeInfo? {
                    if (n.text?.toString()==label || n.contentDescription?.toString()==label) return n
                    for(i in 0 until n.childCount) {
                        val sub=n.getChild(i)?.let(::walk)
                        if(sub!=null)return sub
                    }
                    return null
                }
                val match=walk(root)
                if(match!=null)return match
            }
            SystemClock.sleep(160)
        }while(SystemClock.uptimeMillis()<until)
        return null
    }
    private fun tap(label:String){
        var item=find(label)
        while(item!=null && !item.isClickable)item=item.parent
        check(item?.performAction(AccessibilityNodeInfo.ACTION_CLICK)==true){label}
    }
    @Test fun signedClient(){
        Assume.assumeTrue(InstrumentationRegistry.getArguments().getString("signedSmoke")=="true")
        runner.targetContext.startActivity(Intent(Intent.ACTION_MAIN).setClassName(pkg,pkg+".MainActivity")
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK))
        checkNotNull(find("마케팅방주",12000))
        tap("스토어")
        tap("반응형 홈페이지 제작 (퀄리티형)")
        checkNotNull(find("149,000 캐시"))
        tap("로그인 후 신청하기")
        checkNotNull(find("기존 회원으로 로그인"))
        check(find("현재 테스트 빌드에서는 회원 서버 연결이 꺼져 있어요.",550)==null)
        val root=runner.uiAutomation.rootInActiveWindow
        check(root?.packageName?.toString()==pkg)
        fun hasEnabledEntry(node:AccessibilityNodeInfo):Boolean =
            (node.isEditable && node.isEnabled) || (0 until node.childCount).any { node.getChild(it)?.let(::hasEnabledEntry)==true }
        check(hasEnabledEntry(root))
        runner.uiAutomation.performGlobalAction(android.accessibilityservice.AccessibilityService.GLOBAL_ACTION_BACK)
        checkNotNull(find("로그인 후 신청하기"))
        runner.uiAutomation.performGlobalAction(android.accessibilityservice.AccessibilityService.GLOBAL_ACTION_BACK)
        tap("홈")
        tap("캐시 이용 안내")
        checkNotNull(find("캐시 이용 안내"))
        fun scrollable(node:AccessibilityNodeInfo): AccessibilityNodeInfo? {
            if(node.isScrollable)return node
            for(i in 0 until node.childCount)node.getChild(i)?.let{scrollable(it)}?.let{return it}
            return null
        }
        repeat(4){
            val screen=runner.uiAutomation.rootInActiveWindow
            if(screen?.packageName?.toString()==pkg)scrollable(screen)?.performAction(AccessibilityNodeInfo.ACTION_SCROLL_FORWARD)
            SystemClock.sleep(400)
        }
        checkNotNull(find("Google Play 상품 등록 전입니다. 결제할 수 없어요."))
        checkNotNull(find("로그인하고 잔액 보기"))
    }
}