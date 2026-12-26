package kr.ai.selfmarketing.ark

import android.content.Intent
import android.widget.Toast
import androidx.compose.runtime.Composable
import androidx.compose.ui.platform.LocalContext
import androidx.compose.material3.Text

fun invitation(code:String?):String {
    val valid=code?.takeIf{it.matches(Regex("[A-F0-9]{10}"))}
    val body="사장님, 마케팅방주에서 우리 가게 홍보를 시작해 보세요. 손익 계산과 칼럼을 무료로 이용할 수 있어요."
    val url="https://selfmarketing.ai.kr/app/"
    return if(valid==null) body+"\n안드로이드 앱 설치 · "+url
    else body+"\n추천코드 "+valid+"로 가입하면 우리 둘 다 1,000P씩 받아요. 첫 주문 완료 시 추천인에게 유상 캐시 사용액의 10%가 추가로 적립돼요.\n가입 및 앱 설치 · "+url+"#r="+valid
}

@Composable fun InviteCard(code:String?){
    val context=LocalContext.current
    BoxCard {
        Text(if(code==null)"마케팅방주를 함께 써보세요" else "내 추천코드  "+code,fontWeight=bold)
        Hint(if(code==null)"안드로이드 앱을 설치할 수 있는 공식 링크를 보내요."
             else "가입 시 각각 1,000P, 친구의 첫 주문 완료 시 유상 캐시 사용액의 10%를 내가 받아요. 1P는 보너스 1캐시로 6개월간 사용할 수 있어요.")
        CTA(if(code==null)"앱 설치 링크 공유" else "추천코드와 설치 링크 공유"){
            val send=Intent(Intent.ACTION_SEND).apply {
                type="text/plain"
                putExtra(Intent.EXTRA_TEXT,invitation(code))
            }
            try { context.startActivity(Intent.createChooser(send,"마케팅방주 공유")) }
            catch(_:android.content.ActivityNotFoundException){
                Toast.makeText(context,"공유할 앱을 찾지 못했어요.",Toast.LENGTH_SHORT).show()
            }
        }
    }
}
