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

@Composable fun Metrics(vm:ArkModel,edit:(String)->Unit){
    val month=vm.month
    val sum=Summary(vm.entries.inMonth(month))
    Stack{
        Row(Modifier.fillMaxWidth(),verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.Center){
            IconButton(onClick={vm.month=month.minusMonths(1)}){Icon(Icons.Rounded.ChevronLeft,"지난달")}
            Text("${month.year}년 ${month.monthValue}월",fontSize=18.sp,fontWeight=bold)
            IconButton(enabled=month<YearMonth.from(vm.today),onClick={vm.month=month.plusMonths(1)}){Icon(Icons.Rounded.ChevronRight,"다음 달")}
        }
        BoxCard{
            Hint("광고비를 뺀 예상 이익")
            Text(sum.net.won()+"원",fontSize=29.sp,fontWeight=bold,color=if(sum.net<0)red else green)
            HorizontalDivider(color=line)
            listOf("광고비" to sum.cost.won()+"원","광고 매출" to sum.revenue.won()+"원","광고비 대비 매출 (ROAS)" to sum.roas).forEach{(k,v)->
                Row{Text(k,color=grey,modifier=Modifier.weight(1f));Text(v,fontWeight=bold)}
            }
        }
        CTA("손익 계산하고 기록하기"){edit("")}
        if(sum.entries.isEmpty())Hint("이달에 저장한 기록이 없어요. 집행한 광고비와 매출로 수익성을 확인해 보세요.")
        else {
            BoxCard{
                H("채널별 광고비")
                sum.byChannel.forEach{(ch,cost)->Row{Text(ch);Spread();Text(cost.won()+"원",fontWeight=bold)}
                    LinearProgressIndicator(progress={cost.toFloat()/sum.cost},modifier=Modifier.fillMaxWidth().height(7.dp),trackColor=line)
                }
            }
            H("캠페인 기록")
            sum.entries.forEach{e->BoxCard(Modifier.clickable{edit(e.id)}){
                Hint("${e.day}  ·  ${e.channel}")
                Text(e.name,fontWeight=bold,fontSize=18.sp)
                Hint("광고비 ${e.cost.won()}원   ·   매출 ${e.revenue.won()}원")
                Text("ROAS ${e.roas}  ·  예상 이익 ${e.net.won()}원",color=if(e.net<0)red else green,fontWeight=bold)
            }}
        }
        Hint("저장한 기록만 집계합니다. 고정비와 세금은 반영되지 않아요.")
    }
}
@Composable fun Calculator(vm:ArkModel,editId:String,done:()->Unit){
    val old=vm.entries.find{it.id==editId}
    val context=LocalContext.current
    var day by rememberSaveable{mutableStateOf((old?.day?:vm.today).toString())}
    var channel by rememberSaveable{mutableStateOf(old?.channel?:channels.first())}
    var name by rememberSaveable{mutableStateOf(old?.name?:"")}
    var cost by rememberSaveable{mutableStateOf(old?.cost?.toString()?:"")}
    var sales by rememberSaveable{mutableStateOf(old?.revenue?.toString()?:"")}
    var margin by rememberSaveable{mutableStateOf(old?.margin?.toString()?:"")}
    var orders by rememberSaveable{mutableStateOf(old?.orders?.toString()?:"")}
    var attempted by rememberSaveable{mutableStateOf(false)}
    var remove by remember{mutableStateOf(false)}
    fun digits(s:String,n:Int=11)=s.filter{it in '0'..'9'}.take(n)
    val error=Campaign.error(name,cost,sales,margin,orders)
    val draft=if(Campaign.error("수익",cost,sales,margin,orders)==null)
        Campaign(editId,LocalDate.parse(day),name.trim(),channel,cost.toLong(),sales.toLong(),margin.toInt(),orders.toIntOrNull()) else null
    Stack{
        BoxCard{
            SheetText("광고비 (원)",cost,{cost=digits(it)},"예시 100000",number=true)
            SheetText("광고를 통한 매출 (원)",sales,{sales=digits(it)},"예시 500000",number=true)
            SheetText("광고비 차감 전 마진율 (%)",margin,{margin=digits(it,3)},"예시 40",number=true)
            SheetText("주문 수 (선택)",orders,{orders=digits(it,8)},number=true)
            Hint("마진율은 매출에서 원가와 변동비를 뺀 금액의 비율이에요.")
        }
        if(draft!=null) BoxCard{
            H("예상 이익 ${draft.net.won()}원")
            Text("ROAS  ${draft.roas}",color=green,fontSize=19.sp,fontWeight=bold)
            Hint("손익분기 매출  ${draft.breakEven.won()}원")
            draft.cpa?.let{Hint("주문 한 건당 광고비  ${it.won()}원")}
            Hint("매출 × 마진율 − 광고비 기준이며 고정비와 세금은 별도입니다.")
        }
        BoxCard{
            H("캠페인 정보")
            SheetText("캠페인 이름",name,{name=it.take(40)},"예시 점심 신메뉴 홍보")
            Chips(channels,channel){channel=it}
            OutlinedButton(onClick={
                val d=LocalDate.parse(day)
                val picker=android.app.DatePickerDialog(context,{_,y,m,z->day=LocalDate.of(y,m+1,z).toString()},d.year,d.monthValue-1,d.dayOfMonth)
                picker.datePicker.maxDate=System.currentTimeMillis()
                picker.show()
            }){Text("집행일  "+day)}
            if(attempted && error!=null)Hint(error,red)
            CTA(if(old==null)"성과 기록 저장" else "수정 내용 저장"){
                attempted=true
                if(error==null&&draft!=null){vm.upsert(draft.copy(id=old?.id?:UUID.randomUUID().toString()));done()}
            }
            if(old!=null)TextButton(onClick={remove=true}){Text("기록 삭제",color=red)}
        }
    }
    if(remove && old!=null)Confirm("기록을 삭제할까요?",old.name,"삭제",{remove=false}){remove=false;vm.remove(old.id);done()}
}
@Composable fun SaveIcon(a:Read,vm:ArkModel){
    val saved=a.id in vm.saved
    IconButton(onClick={vm.bookmark(a.id)}){Icon(if(saved)Icons.Rounded.Bookmark else Icons.Rounded.BookmarkBorder,if(saved)"저장 해제" else "칼럼 저장",tint=green)}
}
@Composable fun StoryRow(a:Read,vm:ArkModel,go:()->Unit){
    Row(Modifier.fillMaxWidth().clip(corners).background(Color.White).clickable(onClick=go).padding(start=12.dp,top=12.dp,bottom=12.dp),verticalAlignment=Alignment.CenterVertically){
        Image(painterResource(pic(a.pic)),null,Modifier.size(76.dp).clip(RoundedCornerShape(13.dp)),contentScale=ContentScale.Crop)
        Spacer(Modifier.width(13.dp))
        Column(Modifier.weight(1f),verticalArrangement=Arrangement.spacedBy(5.dp)){
            Text(a.category,color=green,fontWeight=bold,fontSize=12.sp)
            Text(a.label,fontSize=16.sp,lineHeight=23.sp,fontWeight=bold)
        }
        SaveIcon(a,vm)
    }
}
@Composable fun Library(vm:ArkModel,open:(String)->Unit){
    var query by rememberSaveable{mutableStateOf("")}
    var category by rememberSaveable{mutableStateOf("전체")}
    val items=vm.articles.filter{(category=="전체"||it.category==category||category=="저장함"&&it.id in vm.saved)&&
        (it.title+it.label+it.answer+it.lines.joinToString(" ")).contains(query.trim(),ignoreCase=true)}
    Column(Modifier.padding(horizontal=18.dp)){
        OutlinedTextField(query,{query=it.take(80)},modifier=Modifier.fillMaxWidth(),singleLine=true,shape=corners,placeholder={Text("키워드로 칼럼 검색")},leadingIcon={Icon(Icons.Rounded.Search,null)},trailingIcon={if(query.isNotBlank())IconButton(onClick={query=""}){Icon(Icons.Rounded.Close,"검색어 지우기")}})
        Chips(listOf("전체","저장함","홍보 기획","콘텐츠","매장 운영","성과 분석"),category){category=it}
        key(query,category){LazyColumn(verticalArrangement=Arrangement.spacedBy(10.dp),contentPadding=PaddingValues(vertical=10.dp)){
            if(items.isEmpty())item{Hint(if(category=="저장함"&&query.isBlank())"저장한 칼럼이 없어요. 책갈피를 눌러 담아보세요." else "다른 검색어나 분류를 선택해 주세요.")}
            items(items,key={it.id}){a->StoryRow(a,vm){open(a.id)}}
        }}
    }
}
@Composable fun ArticlePage(vm:ArkModel,a:Read){
    Stack{
        Image(painterResource(pic(a.pic)),null,Modifier.fillMaxWidth().aspectRatio(1.95f).clip(corners),contentScale=ContentScale.Crop)
        Row(verticalAlignment=Alignment.CenterVertically){Text(a.category,fontWeight=bold,color=green);Spread();SaveIcon(a,vm)}
        Text(a.title,fontSize=24.sp,lineHeight=34.sp,letterSpacing=(-0.65).sp,fontWeight=bold)
        Hint("마케팅방주 편집팀  ·  ${a.date} 발행")
        Text(a.answer,Modifier.fillMaxWidth().clip(corners).background(mint).padding(18.dp),fontWeight=bold,color=forest,lineHeight=26.sp)
        a.lines.forEach{t->when{
            t.startsWith("#")->H(t.trimStart('#',' '))
            t.startsWith("|")->Text(t.trim('|').split('|').joinToString("   ·   "){it.trim()},Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).background(Color.White).padding(12.dp),lineHeight=23.sp,fontSize=15.sp)
            else->Text(t.replaceFirst(Regex("^- "),"• "),lineHeight=27.sp,color=Color(0xff24383c),fontSize=16.sp)
        }}
        CTA(if(a.id in vm.saved)"저장 해제" else "저장함에 담기"){vm.bookmark(a.id)}
    }
}
@Composable fun Settings(vm:ArkModel,shop:ShopModel,leave:()->Unit,done:()->Unit){
    val open=opener(shop)
    var clear by remember{mutableStateOf(false)}
    Stack{
        BoxCard{
            H("마케팅방주")
            Hint("노아데이터베이스 · Android ${BuildConfig.VERSION_NAME}")
            Hint(if(shop.loggedIn)"회원 계정 연결됨" else "비회원으로 이용 중")
            if(shop.loggedIn)OutlinedButton(onClick={shop.signOut();done()},enabled=!shop.busy){Text("로그아웃")}
        }
        BoxCard{
            H("내 정보 관리")
            Hint("캠페인 기록, 할 일, 저장한 칼럼은 이 기기에 보관됩니다. 비밀번호는 저장하지 않고, 로그인 유지에 필요한 정보만 암호화해 이 기기에 보관하며 로그아웃하면 지웁니다.")
            Hint("로그인과 주문은 마케팅방주 회원 서비스에서 처리합니다. 신청서에 올린 파일은 주문 처리에만 사용합니다."+
                if(BuildConfig.PLAY_READY)" Google Play 충전 시 구매 정보와 가명 처리된 회원 식별자를 사용합니다. 카드 정보는 앱에서 받지 않습니다." else "")
            TextButton(onClick={clear=true}){Text("기기 내 기록 지우기",color=red)}
            for((name,uri) in listOf("개인정보처리방침" to SITE+"/privacy/","이용약관" to SITE+"/terms/"))TextButton(onClick={open(uri)}){Text(name)}
            TextButton(onClick=leave){Text("회원 탈퇴")}
            Hint("고객 지원  cccompanymaster@gmail.com")
        }
    }
    if(clear)Confirm("기기 내 기록을 지울까요?","캠페인·할 일·책갈피가 초기화돼요. 서버의 회원 정보, 캐시와 주문은 유지됩니다.","초기화",{clear=false}){vm.clearAll();shop.draft.clear();clear=false;done()}
}
/** Deletion request, sent from the signed-in account so the operator knows whose it is. */
@Composable fun Leave(shop:ShopModel,done:()->Unit){
    val open=opener(shop)
    var contact by rememberSaveable{mutableStateOf("")}
    var reason by rememberSaveable{mutableStateOf("")}
    var sure by remember{mutableStateOf(false)}
    Stack{
        shop.leaveCode?.let{code->
            BoxCard{H("탈퇴 신청이 접수됐어요");Hint("접수번호 $code");Hint("담당자가 확인한 뒤 남겨 주신 연락처로 처리 결과를 알려 드려요. 남은 유상 캐시는 이용약관에 따라 환불해 드려요.");CTA("확인",click=done)}
            return@Stack
        }
        BoxCard{
            H("탈퇴하면 이렇게 돼요")
            Hint("• 로그인 정보, 이름·연락처, 주문서에 적은 요청 내용과 올린 파일, 받은 결과물을 지워요.")
            Hint("• 남은 유상 캐시는 이용약관에 따라 환불하고, 보너스 캐시는 사라져요.")
            Hint("• 주문·결제 기록(상품, 금액, 날짜)과 증빙 발행 정보는 법에 따라 5년간 따로 보관한 뒤 지워요.")
            Hint("• 이 기기의 캠페인 기록과 할 일은 설정의 ‘기기 내 기록 지우기’로 지울 수 있어요.")
            TextButton(onClick={open(SITE+"/account-deletion/")}){Text("자세한 안내 보기")}
        }
        BoxCard{
            Text("탈퇴 신청",fontWeight=bold,fontSize=19.sp)
            if(!shop.loggedIn)Hint("어느 계정인지 확인할 수 있게 로그인한 뒤 신청해 주세요. 로그인할 수 없으면 위의 ‘자세한 안내 보기’에서 신청할 수 있어요.")
            else{
                SheetText("결과를 받을 연락처 *",contact,{contact=it.take(60)},"휴대폰 번호 또는 이메일")
                SheetText("남기실 말씀 (선택)",reason,{reason=it.take(500)},"환불 계좌는 담당자가 따로 여쭤봐요",multi=true)
                CTA("탈퇴 신청하기",contact.trim().length>=4&&!shop.busy){sure=true}
            }
        }
    }
    if(sure)Confirm("탈퇴를 신청할까요?","진행 중인 주문이 있으면 담당자가 먼저 연락드려요.","탈퇴 신청",{sure=false}){sure=false;shop.leave(contact,reason)}
}
