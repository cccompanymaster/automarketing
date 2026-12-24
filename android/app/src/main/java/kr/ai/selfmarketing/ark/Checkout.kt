package kr.ai.selfmarketing.ark

import android.app.Activity
import android.os.Bundle
import android.content.Intent
import android.net.Uri
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.*
import androidx.compose.foundation.shape.*
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material.icons.automirrored.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.*
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.*
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.*
import androidx.compose.ui.text.style.*
import androidx.compose.ui.unit.*
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.lifecycle.compose.LifecycleResumeEffect
import java.time.*
import java.util.UUID

@Composable fun OrderPage(shop:ShopModel,p:Product,login:()->Unit,charge:()->Unit,accepted:()->Unit){
    val values=shop.draft
    var qty by rememberSaveable(p.name){mutableIntStateOf(p.min)}
    val cost=p.price*qty
    val balance=shop.account?.balance
    var confirm by remember{mutableStateOf(false)}
    var error by remember{mutableStateOf("")}
    val scroll=rememberScrollState()
    Column(Modifier.fillMaxSize()){
        Column(Modifier.weight(1f).verticalScroll(scroll).padding(horizontal=18.dp),verticalArrangement=Arrangement.spacedBy(15.dp)){
            Image(painterResource(pic(p.pic)),null,Modifier.fillMaxWidth().aspectRatio(2.25f).clip(corners),contentScale=ContentScale.Crop)
            H(p.name);Hint(p.note.ifEmpty{p.summary})
            BoxCard{
                Row(verticalAlignment=Alignment.CenterVertically){
                    Text(p.price.won()+" 캐시",fontWeight=bold,color=green,fontSize=18.sp);Spread()
                    if(p.unit.isNotBlank()){
                        IconButton(enabled=qty>p.min&&!shop.busy,onClick={qty-=p.step}){Icon(Icons.Rounded.Remove,"수량 줄이기")}
                        Text(qty.toString(),fontWeight=bold)
                        IconButton(enabled=qty+p.step<=100000&&!shop.busy,onClick={qty+=p.step}){Icon(Icons.Rounded.Add,"수량 늘리기")}
                    }
                }
                Hint(if(p.unit=="월 1회")"한 달 단위로 신청해요. 자동 결제되지 않아요." else "최소 ${p.min}건 · 충전할 때 부가세 포함")
            }
            BoxCard{
                Text("신청 정보",fontWeight=bold,fontSize=19.sp)
                Hint("* 필수 항목이에요. 계정 비밀번호나 결제 정보를 적지 마세요.")
                p.fields.forEach{f->
                    val name=f.label+if(f.required)" *" else ""
                    val field=p.name+":"+f.key
                    val v=values[field].orEmpty()
                    if(f.choices.isNotEmpty()){
                        Text(name,fontWeight=bold)
                        f.choices.forEach{c->Row(Modifier.fillMaxWidth().clickable{values[field]=c;error=""},verticalAlignment=Alignment.CenterVertically){RadioButton(v==c,{values[field]=c;error=""});Text(c,fontSize=15.sp)}}
                    }else SheetText(name,v,{values[field]=it.take(if(f.type=="textarea")1000 else 160);error=""},f.hint,f.type=="textarea")
                }
            }
            Hint("신청 시 입력한 내용은 노아데이터베이스가 주문 접수와 제작에 사용합니다. 자세한 내용은 설정의 개인정보처리방침을 확인해 주세요.")
            Spacer(Modifier.height(4.dp))
        }
        val form=p.fields.associate{it.key to values[p.name+":"+it.key].orEmpty()}
        Column(Modifier.background(Color.White).padding(16.dp),verticalArrangement=Arrangement.spacedBy(9.dp)){
            if(error.isNotBlank())Hint(error,red)
            Row{Text("사용 캐시",fontWeight=bold);Spread();Text(cost.won()+" 캐시",color=green,fontWeight=bold,fontSize=19.sp)}
            if(balance!=null)Hint("보유 ${balance.won()} 캐시"+if(cost>balance)"  ·  ${(cost-balance).won()} 캐시 부족" else "")
            when{
                !shop.loggedIn->CTA("로그인 후 신청하기",!shop.busy,login)
                balance==null->CTA("잔액 다시 확인",!shop.busy){shop.refresh()}
                balance<cost->CTA("캐시 충전하기",!shop.busy,charge)
                else->CTA("신청 내용 확인",!shop.busy){error=p.check(form).orEmpty();if(error.isEmpty())confirm=true}
            }
        }
        if(confirm)Confirm("주문을 신청할까요?","${p.name} · ${qty}건\n보유 캐시에서 ${cost.won()}캐시가 즉시 차감됩니다.\n신청 후 잔액 ${((balance?:0)-cost).won()}캐시","주문 확정",{confirm=false}){
            confirm=false;shop.submit(p,qty,form,{values.clear();accepted()})
        }
    }
}
@Composable fun ChargePage(shop:ShopModel,billing:PlayCash,login:()->Unit){
    var selected by rememberSaveable{mutableStateOf("ark_cash_10000")}
    val price=billing.details[selected]?.oneTimePurchaseOfferDetails?.formattedPrice
    Stack{
        BoxCard{
            Hint("보유 캐시")
            H(if(!shop.loggedIn)"로그인 후 확인" else shop.account?.let{it.balance.won()+" 캐시"}?:"잔액 확인 중")
            Hint("1캐시 = 공급가 1원 · 결제 금액은 부가세 10% 포함")
        }
        H("충전할 금액을 선택하세요")
        Column(verticalArrangement=Arrangement.spacedBy(8.dp)){
            cashPacks.forEach{(id,amount)->
                val selectedNow=id==selected
                val viewPrice=billing.details[id]?.oneTimePurchaseOfferDetails?.formattedPrice
                Row(Modifier.fillMaxWidth().clip(corners).background(if(selectedNow)mint else Color.White)
                    .border(1.dp,if(selectedNow)green else line,corners).clickable{selected=id}.padding(8.dp),verticalAlignment=Alignment.CenterVertically){
                    RadioButton(selectedNow,{selected=id})
                    Text(amount.won()+" 캐시",Modifier.weight(1f),fontSize=15.sp,fontWeight=bold)
                    Text(viewPrice?:((amount*11/10).won()+"원"),fontSize=15.sp,color=forest,fontWeight=bold)
                    Spacer(Modifier.width(8.dp))
                }
            }
        }
        if(billing.status.isNotBlank())Hint(billing.status)
        Hint("일회성 충전이에요. Google Play 결제 승인과 서버 확인이 모두 끝난 후 적립됩니다. 결제 후 반영이 늦으면 구매 복원을 눌러 주세요.")
        if(!shop.loggedIn)CTA("로그인 후 충전하기",click=login) else CTA(price?.let{"Google Play에서 $it 결제"}?:"Google Play 충전",!shop.busy&&price!=null&&shop.loggedIn&&BuildConfig.PLAY_READY){billing.buy(selected)}
        OutlinedButton(onClick={billing.restore()},enabled=BuildConfig.PLAY_READY&&!shop.busy,modifier=Modifier.fillMaxWidth()){Text("구매 복원")}
    }
}
