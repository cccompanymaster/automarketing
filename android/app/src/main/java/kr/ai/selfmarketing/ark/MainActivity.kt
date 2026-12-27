package kr.ai.selfmarketing.ark

import android.app.Activity
import android.os.Bundle
import android.content.Intent
import android.net.Uri
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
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

val green=Color(0xff047655)
val forest=Color(0xff073e35)
val mint=Color(0xffcefae7)
val ink=Color(0xff101e26)
val grey=Color(0xff576873)
val paper=Color(0xfff5f8f8)
val line=Color(0xffe1e9e8)
val red=Color(0xffb53335)
val bold=FontWeight.Bold
val corners=RoundedCornerShape(18.dp)
fun Number.won()=String.format(java.util.Locale.KOREA,"%,d",toLong())
fun pic(s:String)=when(s){
    "ads"->R.drawable.ads; "analytics"->R.drawable.analytics;"creative"->R.drawable.creative
    "web_mobile"->R.drawable.web_mobile;"planning"->R.drawable.planning;"social_video"->R.drawable.social_video
    "editorial"->R.drawable.editorial;"tax"->R.drawable.tax;"reviews"->R.drawable.reviews
    "commerce"->R.drawable.commerce;"consultation"->R.drawable.consultation;"restaurant"->R.drawable.restaurant
    "local_search"->R.drawable.local_search
    else->R.drawable.storefront
}

/** The app is light only; without this, phones in dark mode draw white status icons on white. */
fun ComponentActivity.lightBars(){
    val clear=android.graphics.Color.TRANSPARENT
    enableEdgeToEdge(SystemBarStyle.light(clear,clear),SystemBarStyle.light(clear,clear))
}
const val SITE="https://selfmarketing.ai.kr"
/** Menu-free copies: Google Play doesn't let an app link to pages that lead on to another way of paying. */
const val TERMS=SITE+"/app/terms/"
const val PRIVACY=SITE+"/app/privacy/"
const val DELETION=SITE+"/app/account-deletion/"
class MainActivity:ComponentActivity(){
    private val shop:ShopModel by viewModels()
    override fun onCreate(savedInstanceState:Bundle?){
        super.onCreate(savedInstanceState)
        lightBars()
        if(savedInstanceState==null)takeLogin(intent)
        setContent{
            ArkTheme{Ark(this,shop=shop)}
        }
    }
    override fun onNewIntent(intent:Intent){super.onNewIntent(intent);takeLogin(intent)}
    private fun takeLogin(intent:Intent?){loginCode(intent?.dataString)?.let{intent?.data=null;shop.finishSocial(it)}}
}
@Composable fun ArkTheme(content:@Composable ()->Unit)=MaterialTheme(colorScheme=lightColorScheme(primary=green,background=paper,onBackground=ink,
    surface=Color.White,onSurface=ink,onSurfaceVariant=grey,outline=Color(0xff82928e),secondaryContainer=mint,
    onSecondaryContainer=forest,primaryContainer=mint,onPrimaryContainer=forest,error=red,
    surfaceContainerHigh=Color.White,surfaceContainerHighest=line),content=content)
/** Opens a web page or mail address, telling the member when nothing on the phone can. */
@Composable fun opener(shop:ShopModel):(String)->Unit{
    val context=LocalContext.current
    return {uri->runCatching{context.startActivity(if(uri.startsWith("mailto:"))Intent(Intent.ACTION_SENDTO,Uri.parse(uri)) else browserTab(uri))}
        .onFailure{shop.message="열 수 있는 앱을 찾지 못했습니다."}}
}
@Composable fun CTA(label:String,enabled:Boolean=true,click:()->Unit){
    Button(onClick=click,enabled=enabled,shape=RoundedCornerShape(14.dp),modifier=Modifier.fillMaxWidth().heightIn(min=54.dp)){
        Text(label,fontWeight=bold,fontSize=16.sp)
    }
}
@Composable fun Hint(s:String,color:Color=grey)=Text(s,color=color,fontSize=14.sp,lineHeight=21.sp)
@Composable fun H(s:String)=Text(s,fontSize=21.sp,lineHeight=29.sp,fontWeight=FontWeight.ExtraBold,letterSpacing=(-0.7).sp)
@Composable fun BoxCard(mod:Modifier=Modifier,content:@Composable ColumnScope.()->Unit){
    Column(mod.fillMaxWidth().clip(corners).background(Color.White).padding(18.dp),verticalArrangement=Arrangement.spacedBy(11.dp),content=content)
}
@Composable fun RowScope.Spread()=Spacer(Modifier.weight(1f))
@Composable fun Stack(content:@Composable ColumnScope.()->Unit) {
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal=18.dp).padding(top=8.dp,bottom=30.dp),verticalArrangement=Arrangement.spacedBy(16.dp),content=content)
}
@Composable fun Bar(title:String,back:(()->Unit)?=null,end:@Composable RowScope.()->Unit={}){
    Row(Modifier.fillMaxWidth().heightIn(min=60.dp).padding(start=if(back==null)18.dp else 5.dp,end=9.dp),verticalAlignment=Alignment.CenterVertically){
        if(back!=null)IconButton(onClick=back){Icon(Icons.AutoMirrored.Rounded.ArrowBack,"뒤로")}
        if(title=="마케팅방주")Image(painterResource(R.drawable.ark),null,Modifier.size(33.dp).padding(end=4.dp))
        Text(title,fontWeight=FontWeight.ExtraBold,fontSize=21.sp,letterSpacing=(-0.8).sp,modifier=Modifier.weight(1f),maxLines=1,overflow=TextOverflow.Ellipsis)
        end()
    }
}
@Composable fun Chips(labels:List<String>,chosen:String,onSelect:(String)->Unit){
    Row(Modifier.horizontalScroll(rememberScrollState()),horizontalArrangement=Arrangement.spacedBy(7.dp)){
        labels.forEach{label->
            FilterChip(selected=label==chosen,onClick={onSelect(label)},label={Text(label,fontWeight=bold,fontSize=14.sp,modifier=Modifier.padding(vertical=3.dp))},
                shape=CircleShape,border=null,colors=FilterChipDefaults.filterChipColors(containerColor=Color.White,labelColor=grey,selectedContainerColor=forest,selectedLabelColor=Color.White))
        }
    }
}
@Composable fun Confirm(title:String,body:String,yes:String,close:()->Unit,action:()->Unit){
    AlertDialog(onDismissRequest=close,title={Text(title,fontWeight=bold)},text={Text(body,lineHeight=24.sp)},confirmButton={TextButton(onClick=action){Text(yes,fontWeight=bold)}},dismissButton={TextButton(onClick=close){Text("취소")}})
}
private val nav=listOf("홈" to Icons.Rounded.Home,"스토어" to Icons.Rounded.Storefront,"주문" to Icons.AutoMirrored.Rounded.ReceiptLong,"성과" to Icons.Rounded.Insights,"칼럼" to Icons.AutoMirrored.Rounded.MenuBook)
@Composable fun Ark(host:Activity,vm:ArkModel=viewModel(),shop:ShopModel=viewModel()){
    val billing=remember{PlayCash(host,shop)}
    var tab by rememberSaveable{mutableIntStateOf(0)}
    var page by rememberSaveable{mutableStateOf("")}
    var selected by rememberSaveable{mutableStateOf("")}
    var work by rememberSaveable{mutableStateOf("")}
    var reading by rememberSaveable{mutableStateOf("")}
    var editId by rememberSaveable{mutableStateOf("")}
    var next by rememberSaveable{mutableStateOf("")}
    var shortage by rememberSaveable{mutableLongStateOf(0L)}
    var backTo by rememberSaveable{mutableStateOf("")}
    val holder=androidx.compose.runtime.saveable.rememberSaveableStateHolder()
    val snackbar=remember{SnackbarHostState()}
    fun show(p:String){page=p;shop.message=""}
    fun root(i:Int){tab=i;page="";next="";backTo=""}
    fun auth(p:String){if(shop.loggedIn)show(p)else{next=p;show("로그인")}}
    fun product(p:Product){holder.removeState("상품 신청");selected=p.name;show("상품 신청")}
    fun back(){if(!shop.busy)when{
        shop.consentNeeded->shop.decline()
        page=="회원 탈퇴"->show("설정")
        page=="로그인"->{show(if(next=="상품 신청"||next=="캐시 충전")next else "");next=""}
        page=="캐시 충전"->{show(backTo);backTo=""}
        page!=""->show("")
        else->root(0)
    }}
    LaunchedEffect(shop.signInComplete){
        if(shop.signInComplete){ show(next); next=""; shop.signInComplete=false }
    }
    LaunchedEffect(shop.orderAccepted){
        if(shop.orderAccepted){root(2);shop.orderAccepted=false}
    }
    LifecycleResumeEffect(Unit){vm.checkDate();billing.restore(true);onPauseOrDispose{}}
    DisposableEffect(Unit){onDispose{billing.close()}}
    LaunchedEffect(shop.loggedIn){if(shop.loggedIn)billing.start()}
    LaunchedEffect(shop.message){if(shop.message.isNotBlank()){snackbar.currentSnackbarData?.dismiss();snackbar.showSnackbar(shop.message);shop.message=""}}
    BackHandler(enabled=page!=""||tab!=0||shop.busy||shop.consentNeeded){back()}
    Scaffold(modifier=Modifier.imePadding(),snackbarHost={SnackbarHost(snackbar)},bottomBar={
        if(page.isEmpty()&&!shop.consentNeeded)NavigationBar(containerColor=Color.White,tonalElevation=0.dp){
            nav.forEachIndexed{i,(label,icon)->NavigationBarItem(selected=tab==i,onClick={root(i)},icon={Icon(icon,null)},label={Text(label,fontSize=12.sp,fontWeight=bold)},
                colors=NavigationBarItemDefaults.colors(selectedTextColor=green,selectedIconColor=green,indicatorColor=mint,unselectedIconColor=grey,unselectedTextColor=grey))}
        }
    }){pad->
        Box(Modifier.padding(pad).fillMaxSize(),contentAlignment=Alignment.TopCenter){
            Column(Modifier.widthIn(max=770.dp).fillMaxSize()){
                if(shop.consentNeeded)Bar("약관 동의",::back) else if(page.isNotBlank())Bar(page,::back) else Bar(listOf("마케팅방주","스토어","내 주문","마케팅 성과","사장님 칼럼")[tab]){
                    if(tab==2 && shop.loggedIn)IconButton(onClick={shop.refresh()},enabled=!shop.busy){Icon(Icons.Rounded.Refresh,"주문 내역 새로고침")}
                    if(!shop.loggedIn)TextButton(onClick={auth("")}){Text("로그인",fontWeight=bold)}
                    IconButton(onClick={show("설정")}){Icon(Icons.Rounded.Settings,"설정",tint=grey)}
                }
                if(shop.busy)LinearProgressIndicator(Modifier.fillMaxWidth())
                if(page=="상품 신청" && !shop.loggedIn && !shop.connected) Text("테스트 빌드 · 상품 확인과 신청서 작성이 가능합니다.",Modifier.fillMaxWidth().background(mint).padding(12.dp),color=forest,fontSize=13.sp)
                if(shop.consentNeeded)ConsentPage(shop)
                else holder.SaveableStateProvider(if(page.isEmpty())"tab$tab" else page){
                    when(page){
                        "상품 신청"->shop.catalog.find{it.name==selected}.let{p->if(p==null)Stack{BoxCard{H("지금은 신청할 수 없는 상품이에요");Hint("판매가 끝났거나 잠시 멈춘 상품이에요. 다른 상품을 둘러봐 주세요.");CTA("스토어로 가기"){root(1)}}} else OrderPage(shop,p,{auth("상품 신청")},{missing->shortage=missing;backTo="상품 신청";holder.removeState("캐시 충전");auth("캐시 충전")})}
                        "캐시 충전"->ChargePage(shop,billing,if(backTo=="상품 신청")shortage else 0L){auth("캐시 충전")}
                        "로그인"->Login(shop)
                        "칼럼 읽기"->ArticlePage(vm,vm.articles.first{it.id==reading})
                        "손익 계산기","기록 수정"->Calculator(vm,editId){root(3)}
                        "설정"->Settings(vm,shop,{show("회원 탈퇴")}){root(0)}
                        "회원 탈퇴"->Leave(shop){show("설정")}
                        "받은 결과물"->WorkPage(shop,shop.account?.works?.find{it.id==work})
                        else->when(tab){
                            0->Home(vm,shop,{root(it)},::product,{show("캐시 충전")},{editId="";holder.removeState("손익 계산기");show("손익 계산기")},{reading=it;holder.removeState("칼럼 읽기");show("칼럼 읽기")})
                            1->Store(shop,::product)
                            2->Orders(shop,{auth("")},{show("캐시 충전")},{root(1)}){work=it;holder.removeState("받은 결과물");show("받은 결과물")}
                            3->Metrics(vm){editId=it;holder.removeState(if(it.isEmpty())"손익 계산기" else "기록 수정");show(if(it.isEmpty())"손익 계산기" else "기록 수정")}
                            4->Library(vm){reading=it;holder.removeState("칼럼 읽기");show("칼럼 읽기")}
                        }
                    }
                }
            }
        }
    }
}
