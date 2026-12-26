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

@Composable fun Balance(shop:ShopModel,charge:()->Unit){
    Box(Modifier.fillMaxWidth().clip(RoundedCornerShape(22.dp)).background(Brush.linearGradient(listOf(Color(0xff052e2d),Color(0xff075642))))){
        Canvas(Modifier.matchParentSize()){
            val w=size.width;val h=size.height
            for(i in 0..6){
                val curve=Path().apply{moveTo(w*.38f,h*1.15f+i*9);cubicTo(w*.67f,h*.12f+i*12,w*.8f,h*1.02f+i*7,w*1.12f,h*.03f+i*8)}
                drawPath(curve,Color(0x396ff5bf),style=androidx.compose.ui.graphics.drawscope.Stroke(1.2.dp.toPx()))
            }
        }
        Column(Modifier.padding(21.dp),verticalArrangement=Arrangement.spacedBy(7.dp)){
            Text(if(shop.loggedIn)"내 보유 캐시" else "사장님을 위한 마케팅 도구",color=Color(0xffa9efd5),fontSize=14.sp,fontWeight=bold)
            Text(if(shop.loggedIn)shop.account?.let{it.balance.won()+" 캐시"}?:"잔액 확인 중" else "우리 가게 홍보,\n한곳에서 관리해요",color=Color.White,fontWeight=FontWeight.ExtraBold,
                lineHeight=34.sp,fontSize=26.sp,letterSpacing=(-1).sp)
            Spacer(Modifier.height(3.dp))
            Button(onClick=charge,colors=ButtonDefaults.buttonColors(containerColor=mint,contentColor=forest),shape=RoundedCornerShape(12.dp),contentPadding=PaddingValues(horizontal=16.dp,vertical=10.dp)){
                Text(if(BuildConfig.PLAY_READY)"캐시 충전" else "캐시 이용 안내",fontWeight=bold)
            }
        }
    }
}
@Composable fun Home(vm:ArkModel,shop:ShopModel,tab:(Int)->Unit,product:(Product)->Unit,charge:()->Unit,calc:()->Unit,read:(String)->Unit){
    var add by remember{mutableStateOf(false)}
    var text by remember{mutableStateOf("")}
    var delete by remember{mutableStateOf<PlanItem?>(null)}
    Stack{
        Balance(shop,charge)
        Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.SpaceEvenly){
            listOf(Triple("상품 신청",Icons.Rounded.Storefront,{tab(1)}),Triple("주문 확인",Icons.AutoMirrored.Rounded.ReceiptLong,{tab(2)}),
                Triple("손익 계산",Icons.Rounded.Calculate,calc),Triple("칼럼",Icons.AutoMirrored.Rounded.MenuBook,{tab(4)})).forEachIndexed{i,(n,icon,go)->
                Column(Modifier.weight(1f).clip(corners).clickable(onClick=go).padding(vertical=5.dp),horizontalAlignment=Alignment.CenterHorizontally){
                    Box(Modifier.size(50.dp).clip(RoundedCornerShape(16.dp)).background(listOf(Color(0xffd7f7e9),Color(0xffe1edff),Color(0xffffedd8),Color(0xffebe8ff))[i]),contentAlignment=Alignment.Center){
                        Icon(icon,null,Modifier.size(25.dp),tint=listOf(green,Color(0xff255fbd),Color(0xffaa5719),Color(0xff5546af))[i])
                    }
                    Spacer(Modifier.height(7.dp));Text(n,fontWeight=bold,fontSize=14.sp)
                }
            }
        }
        Row(verticalAlignment=Alignment.CenterVertically){H("가게를 알리는 첫걸음");Spread(); TextButton(onClick={tab(1)}){Text("전체 보기");Icon(Icons.Rounded.ChevronRight,null,Modifier.size(18.dp))}}
        Row(horizontalArrangement=Arrangement.spacedBy(12.dp)){shop.catalog.take(2).forEach{p->
            Column(Modifier.weight(1f).clip(corners).background(Color.White).clickable{product(p)}){
                Image(painterResource(pic(p.pic)),null,Modifier.fillMaxWidth().aspectRatio(1.55f),contentScale=ContentScale.Crop)
                Column(Modifier.padding(12.dp),verticalArrangement=Arrangement.spacedBy(4.dp)){
                    Text(p.name.substringBefore(" ("),fontSize=15.sp,fontWeight=bold,letterSpacing=(-0.5).sp)
                    Text(p.price.won()+" 캐시",color=green,fontSize=15.sp,fontWeight=bold)
                }
            }
        }}
        InviteCard(shop.inviteCode)
        BoxCard{
            val done=vm.plan.count{it.done}
            Row(verticalAlignment=Alignment.CenterVertically){H("오늘 할 일");Spacer(Modifier.width(8.dp));Text("$done / ${vm.plan.size}",color=green,fontWeight=bold);Spread();IconButton(onClick={add=true}){Icon(Icons.Rounded.Add,"할 일 추가")}}
            if(vm.plan.isNotEmpty())LinearProgressIndicator(progress={done.toFloat()/vm.plan.size},modifier=Modifier.fillMaxWidth(),trackColor=line)
            vm.plan.forEach{item->Row(verticalAlignment=Alignment.CenterVertically){
                val toggle={vm.changePlan(vm.plan.map{if(it.id==item.id)it.copy(done=!it.done)else it})}
                Checkbox(item.done,{toggle()})
                Text(item.text,Modifier.weight(1f).clickable{toggle()},color=if(item.done)grey else ink,textDecoration=if(item.done)TextDecoration.LineThrough else null)
                IconButton(onClick={delete=item}){Icon(Icons.Rounded.Close,"할 일 지우기",Modifier.size(18.dp),tint=grey)}
            }}
            Hint("매일 새 체크리스트로 시작해요.")
        }
        H("오늘의 마케팅 팁")
        val post=vm.articles[(vm.today.dayOfYear-1)%vm.articles.size]
        StoryRow(post,vm){read(post.id)}
    }
    if(add)AlertDialog(onDismissRequest={add=false},title={Text("오늘 할 일")},text={OutlinedTextField(text,{text=it.take(80)},singleLine=true,label={Text("할 일 입력")})},confirmButton={TextButton(enabled=text.isNotBlank(),onClick={vm.addTask(text);add=false;text=""}){Text("추가")}},dismissButton={TextButton(onClick={add=false}){Text("취소")}})
    delete?.let{item->Confirm("할 일을 지울까요?",item.text,"지우기",{delete=null}){vm.changePlan(vm.plan-item);delete=null}}
}
@Composable fun Store(shop:ShopModel,open:(Product)->Unit){
    var category by rememberSaveable{mutableStateOf("전체")}
    val items=shop.catalog.filter{category=="전체"||it.section==category}
    LazyColumn(Modifier.fillMaxSize(),contentPadding=PaddingValues(18.dp,2.dp,18.dp,24.dp),verticalArrangement=Arrangement.spacedBy(12.dp)){
        item{Chips(listOf("전체","디자인","콘텐츠","검색"),category){category=it}}
        item{Hint("상품 ${items.size}개  ·  1캐시 = 공급가 1원, 충전 시 부가세 포함")}
        items(items,key={it.name}){p->
            Row(Modifier.fillMaxWidth().clip(corners).background(Color.White).clickable{open(p)}.padding(13.dp),verticalAlignment=Alignment.CenterVertically){
                Image(painterResource(pic(p.pic)),null,Modifier.size(92.dp).clip(RoundedCornerShape(13.dp)),contentScale=ContentScale.Crop)
                Spacer(Modifier.width(14.dp))
                Column(Modifier.weight(1f),verticalArrangement=Arrangement.spacedBy(5.dp)){
                    Text(p.name,fontWeight=bold,lineHeight=23.sp,fontSize=16.sp)
                    Hint(p.summary)
                    Text(p.price.won()+" 캐시"+if(p.min>1)" · 최소 ${p.min}건" else "",fontWeight=bold,color=green)
                }
            }
        }
    }
}
@Composable fun SheetText(label:String,value:String,edit:(String)->Unit,hint:String="",multi:Boolean=false,number:Boolean=false){
    OutlinedTextField(value,edit,modifier=Modifier.fillMaxWidth(),shape=RoundedCornerShape(13.dp),label={Text(label)},singleLine=!multi,
        minLines=if(multi)3 else 1,placeholder={if(hint.isNotBlank())Text(hint)},keyboardOptions=KeyboardOptions(keyboardType=if(number)KeyboardType.Number else KeyboardType.Text))
}
@Composable fun Login(shop:ShopModel){
    var email by remember{mutableStateOf("")}
    var pw by remember{mutableStateOf("")}
    Stack{
        BoxCard{
            Image(painterResource(R.drawable.ark),null,Modifier.size(53.dp))
            H("기존 회원으로 로그인")
            Hint("처음이세요? 설치 안내 페이지에서 이메일로 가입한 뒤 이곳에서 로그인해 주세요.")
            Hint("마케팅방주에 등록한 이메일 계정으로 로그인하면 웹에서 사용하던 캐시와 주문 내역을 확인할 수 있어요.")
            if(!shop.connected)Hint("현재 테스트 빌드에서는 회원 서버 연결이 꺼져 있어요.",red)
            OutlinedTextField(email,{email=it},enabled=shop.connected,label={Text("이메일")},modifier=Modifier.fillMaxWidth(),keyboardOptions=KeyboardOptions(keyboardType=KeyboardType.Email),singleLine=true)
            OutlinedTextField(pw,{pw=it},enabled=shop.connected,label={Text("비밀번호")},modifier=Modifier.fillMaxWidth(),keyboardOptions=KeyboardOptions(keyboardType=KeyboardType.Password),visualTransformation=PasswordVisualTransformation(),singleLine=true)
            CTA("로그인",shop.connected && email.contains('@') && pw.isNotEmpty()&&!shop.busy){shop.signIn(email,pw);pw=""}
        }
        Hint("로그인 정보는 기기에 저장하지 않아요. 비회원도 상품 둘러보기, 손익 계산, 칼럼을 이용할 수 있어요.")
    }
}
@Composable fun Orders(shop:ShopModel,login:()->Unit,charge:()->Unit,store:()->Unit){
    val a=shop.account
    Stack{
        Balance(shop,charge)
        H("최근 주문")
        when{
            !shop.loggedIn->BoxCard{Hint("로그인하면 주문 접수부터 제작 완료까지 확인할 수 있어요.");CTA("로그인하고 확인",click=login)}
            a==null->BoxCard{Hint("회원 정보를 불러와 주세요.");CTA("다시 불러오기",!shop.busy){shop.refresh()}}
            a.orders.isEmpty()->BoxCard{Hint("아직 주문한 상품이 없어요.");CTA("스토어 둘러보기",click=store)}
            else->a.orders.forEach{o->BoxCard{
                Row{Text(o.date,color=grey);Spread();Text(o.state,color=green,fontWeight=bold)}
                Text(o.title,fontSize=18.sp,fontWeight=bold);Hint("${o.qty}건  ·  ${o.amount.won()} 캐시")
            }}
        }
    }
}
