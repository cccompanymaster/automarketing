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
import androidx.compose.foundation.selection.toggleable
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
import androidx.compose.ui.graphics.vector.addPathNodes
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
    val open=opener(shop)
    Stack{
        shop.newVersion?.let{v->BoxCard{
            Text("새 버전($v)이 나왔어요",fontWeight=bold,fontSize=17.sp)
            Hint("설치 파일을 받아 지금 앱 위에 그대로 설치해 주세요. 앱을 지우지 않으면 이 기기의 기록이 남아요.")
            CTA("새 버전 받기"){open(SITE+"/app/")}
        }}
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
        item{Chips(listOf("전체")+shop.catalog.map{it.section}.distinct(),category){category=it}}
        item{Hint("상품 ${items.size}개  ·  1캐시 = 공급가 1원"+if(BuildConfig.PLAY_READY)", 충전 시 부가세 포함" else "")}
        items(items,key={it.name}){p->
            Row(Modifier.fillMaxWidth().clip(corners).background(Color.White).clickable{open(p)}.padding(13.dp),verticalAlignment=Alignment.CenterVertically){
                Image(painterResource(pic(p.pic)),null,Modifier.size(92.dp).clip(RoundedCornerShape(13.dp)),contentScale=ContentScale.Crop)
                Spacer(Modifier.width(14.dp))
                Column(Modifier.weight(1f),verticalArrangement=Arrangement.spacedBy(5.dp)){
                    Text(p.name,fontWeight=bold,lineHeight=23.sp,fontSize=16.sp)
                    Hint(p.summary)
                    Text(p.price.won()+" 캐시"+if(p.min>1)" · 최소 ${p.min}${p.counter}" else "",fontWeight=bold,color=green)
                }
            }
        }
    }
}
@Composable fun SheetText(label:String,value:String,edit:(String)->Unit,hint:String="",multi:Boolean=false,number:Boolean=false){
    OutlinedTextField(value,edit,modifier=Modifier.fillMaxWidth(),shape=RoundedCornerShape(13.dp),label={Text(label)},singleLine=!multi,
        minLines=if(multi)3 else 1,placeholder={if(hint.isNotBlank())Text(hint)},keyboardOptions=KeyboardOptions(keyboardType=if(number)KeyboardType.Number else KeyboardType.Text))
}
private fun symbol(path:String,box:Float)=ImageVector.Builder("login",18.dp,18.dp,box,box).addPath(addPathNodes(path),fill=SolidColor(Color.Black)).build()
// Same symbols and brand colours as the website's login buttons.
private val kakaoSymbol by lazy{symbol("M12 3C6.48 3 2 6.58 2 11c0 2.83 1.84 5.31 4.6 6.72l-.94 3.44c-.08.3.26.54.52.37l4.12-2.72c.56.08 1.13.12 1.7.12 5.52 0 10-3.58 10-8S17.52 3 12 3Z",24f)}
private val naverSymbol by lazy{symbol("M16.273 12.845 7.376 0H0v24h7.726V11.156L16.624 24H24V0h-7.727v12.845Z",24f)}
@Composable private fun SocialButton(p:Social,enabled:Boolean,click:()->Unit){
    val kakao=p==Social.KAKAO
    val content=if(kakao)Color(0xd9000000) else Color.White
    Button(onClick=click,enabled=enabled,shape=RoundedCornerShape(12.dp),modifier=Modifier.fillMaxWidth().heightIn(min=52.dp),
        colors=ButtonDefaults.buttonColors(containerColor=if(kakao)Color(0xfffee500) else Color(0xff03a94d),contentColor=content)){
        Icon(if(kakao)kakaoSymbol else naverSymbol,null,Modifier.size(if(kakao)18.dp else 16.dp),tint=if(kakao)Color.Black else Color.White)
        Spacer(Modifier.width(9.dp));Text(p.label+" 로그인",fontWeight=bold,fontSize=16.sp)
    }
}
@Composable fun Login(shop:ShopModel){
    val context=LocalContext.current
    var email by remember{mutableStateOf("")}
    var pw by remember{mutableStateOf("")}
    Stack{
        BoxCard{
            Image(painterResource(R.drawable.ark),null,Modifier.size(53.dp))
            H("마케팅방주 계정으로 계속하기")
            Hint("홈페이지에서 쓰던 계정으로 로그인하면 보유 캐시와 주문 내역이 그대로 보여요. 카카오·네이버는 처음이어도 바로 가입돼요.")
            if(!shop.connected)Hint("현재 테스트 빌드에서는 회원 서버 연결이 꺼져 있어요.",red)
            for(p in Social.entries)SocialButton(p,shop.connected&&!shop.busy){
                runCatching{context.startActivity(browserTab(shop.startSocial(p)))}.onFailure{shop.message="로그인 화면을 열 브라우저를 찾지 못했어요."}
            }
        }
        BoxCard{
            Text("이메일로 로그인",fontWeight=bold,fontSize=17.sp)
            OutlinedTextField(email,{email=it},enabled=shop.connected,label={Text("이메일")},modifier=Modifier.fillMaxWidth(),keyboardOptions=KeyboardOptions(keyboardType=KeyboardType.Email),singleLine=true)
            OutlinedTextField(pw,{pw=it},enabled=shop.connected,label={Text("비밀번호")},modifier=Modifier.fillMaxWidth(),keyboardOptions=KeyboardOptions(keyboardType=KeyboardType.Password),visualTransformation=PasswordVisualTransformation(),singleLine=true)
            CTA("로그인",shop.connected && email.contains('@') && pw.isNotEmpty()&&!shop.busy){shop.signIn(email,pw);pw=""}
        }
        Hint("비밀번호는 기기에 저장하지 않고, 로그인 유지에 필요한 정보만 암호화해 보관해요. 로그인하지 않아도 상품 둘러보기, 손익 계산, 칼럼을 이용할 수 있어요.")
    }
}
@Composable fun ConsentPage(shop:ShopModel){
    var terms by rememberSaveable{mutableStateOf(false)}
    var privacy by rememberSaveable{mutableStateOf(false)}
    var marketing by rememberSaveable{mutableStateOf(false)}
    var invite by rememberSaveable{mutableStateOf("")}
    var reading by remember{mutableStateOf(false)}
    val open=opener(shop)
    @Composable fun Line(label:String,required:Boolean,value:Boolean,set:(Boolean)->Unit,view:()->Unit){
        Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).toggleable(value,role=Role.Checkbox,onValueChange=set),verticalAlignment=Alignment.CenterVertically){
            Checkbox(value,null,Modifier.padding(12.dp))
            Text((if(required)"[필수] " else "[선택] ")+label,Modifier.weight(1f),fontSize=15.sp,lineHeight=21.sp)
            TextButton(onClick=view){Text("보기")}
        }
    }
    Stack{
        BoxCard{
            H("처음 오셨네요! 약관에 동의해 주세요")
            Hint("필수 항목에 동의하면 가입이 끝나요. 선택 항목은 동의하지 않아도 모든 기능을 쓸 수 있어요.")
            Line("이용약관 동의",true,terms,{terms=it}){open(TERMS)}
            Line("개인정보 수집·이용 동의",true,privacy,{privacy=it}){open(PRIVACY)}
            Line("마케팅 활용 및 정보 수신 동의",false,marketing,{marketing=it}){reading=true}
            SheetText("추천코드 (있으면)",invite,{invite=it.take(12)},"예: ABCDEF1234")
        }
        CTA("동의하고 시작하기",terms&&privacy&&!shop.busy){shop.agree(Consent(terms,privacy,marketing),invite)}
        TextButton(onClick={shop.decline()},enabled=!shop.busy,modifier=Modifier.fillMaxWidth()){Text("동의하지 않고 로그아웃",color=grey)}
    }
    if(reading)AlertDialog(onDismissRequest={reading=false},title={Text("마케팅 활용 및 정보 수신 동의 (선택)",fontWeight=bold,fontSize=18.sp)},
        text={Column(Modifier.verticalScroll(rememberScrollState())){Text(shop.legal.getString("marketing"),fontSize=14.sp,lineHeight=22.sp)}},
        confirmButton={TextButton(onClick={reading=false}){Text("닫기")}})
}
@Composable fun Orders(shop:ShopModel,login:()->Unit,charge:()->Unit,store:()->Unit,read:(String)->Unit){
    val a=shop.account
    Stack{
        Balance(shop,charge)
        if(a!=null&&a.works.isNotEmpty()){
            H("받은 결과물")
            a.works.forEach{w->
                Row(Modifier.fillMaxWidth().clip(corners).background(Color.White).clickable{read(w.id)}.padding(18.dp),verticalAlignment=Alignment.CenterVertically){
                    Column(Modifier.weight(1f),verticalArrangement=Arrangement.spacedBy(5.dp)){Text(w.title,fontSize=16.sp,fontWeight=bold);Hint(w.date+" 도착")}
                    Icon(Icons.Rounded.ChevronRight,"내용 보기",tint=grey)
                }
            }
        }
        H("최근 주문")
        when{
            !shop.loggedIn->BoxCard{Hint("로그인하면 주문 접수부터 제작 완료까지, 도착한 결과물도 바로 볼 수 있어요.");CTA("로그인하고 확인",click=login)}
            a==null->BoxCard{Hint("회원 정보를 불러와 주세요.");CTA("다시 불러오기",!shop.busy){shop.refresh()}}
            a.orders.isEmpty()->BoxCard{Hint("아직 주문한 상품이 없어요.");CTA("스토어 둘러보기",click=store)}
            else->a.orders.forEach{o->BoxCard{
                Row{Text(o.date,color=grey);Spread();Text(o.state,color=green,fontWeight=bold)}
                Text(o.title,fontSize=18.sp,fontWeight=bold);Hint("수량 ${o.qty.won()}  ·  ${o.amount.won()} 캐시")
            }}
        }
    }
}
/** One delivered manuscript or material, with its links live and the whole text copyable. */
@Composable fun WorkPage(shop:ShopModel,w:Work?){
    val context=LocalContext.current
    Stack{
        if(w==null){BoxCard{Hint("결과물을 다시 불러와 주세요.");CTA("다시 불러오기",!shop.busy){shop.refresh()}};return@Stack}
        H(w.title);Hint(w.date+" 도착")
        CTA("내용 전체 복사"){
            context.getSystemService(android.content.ClipboardManager::class.java).setPrimaryClip(android.content.ClipData.newPlainText(w.title,w.body))
            shop.message="복사했어요. 원하는 곳에 붙여 넣어 주세요."
        }
        BoxCard{androidx.compose.foundation.text.selection.SelectionContainer{Text(linked(w.body),fontSize=16.sp,lineHeight=26.sp)}}
    }
}
fun linked(body:String)=buildAnnotatedString{
    var at=0
    for(m in Regex("https?://[^\\s<>\"']+").findAll(body)){
        append(body.substring(at,m.range.first))
        withLink(LinkAnnotation.Url(m.value,TextLinkStyles(SpanStyle(color=green,textDecoration=TextDecoration.Underline)))){append(m.value)}
        at=m.range.last+1
    }
    append(body.substring(at))
}
