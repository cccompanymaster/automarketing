package kr.ai.selfmarketing.ark

import org.json.JSONArray
import org.json.JSONObject
import java.io.InputStream
import java.net.InetAddress
import java.net.ServerSocket
import java.util.Collections
import kotlin.concurrent.thread

/** Answers like the member server does, including login expiry and token rotation. */
class FakeStore:AutoCloseable {
    val uid="11111111-2222-4333-8444-555555555555"
    class Hit(val method:String,val path:String,val auth:String?,val body:ByteArray){val json get()=JSONObject(String(body))}
    val hits:MutableList<Hit> =Collections.synchronizedList(mutableListOf())
    @Volatile var access="access-1"
    @Volatile var refresh="refresh-1"
    @Volatile var consents=true
    @Volatile var lifetime=3600
    @Volatile var offered=1
    @Volatile var orderError:String?=null
    @Volatile var metadata=JSONObject()
    private var serial=1
    private val server=ServerSocket(0,50,InetAddress.getByName("127.0.0.1"))
    val base="http://127.0.0.1:"+server.localPort
    val api get()=StoreApi(base,"sb_publishable_test",base)
    init{thread(isDaemon=true){while(true){
        val socket=try{server.accept()}catch(_:java.io.IOException){break}
        socket.use{
            val input=it.getInputStream().buffered()
            val (method,path)=line(input).split(' ')
            val headers=generateSequence{line(input).ifEmpty{null}}.associate{h->h.substringBefore(':').lowercase() to h.substringAfter(':').trim()}
            val hit=Hit(method,path,headers["authorization"],ByteArray(headers["content-length"]?.toInt()?:0).also{b->java.io.DataInputStream(input).readFully(b)})
            hits+=hit
            val (status,body)=try{reply(hit)}catch(e:Exception){500 to e.toString()}
            val bytes=body.toByteArray()
            it.getOutputStream().apply{write("HTTP/1.1 $status X\r\nContent-Length: ${bytes.size}\r\nConnection: close\r\n\r\n".toByteArray());write(bytes);flush()}
        }
    }}}
    private fun line(i:InputStream)=buildString{while(true){val c=i.read();if(c<0||c==10)break;if(c!=13)append(c.toChar())}}
    fun calls(part:String)=synchronized(hits){hits.filter{part in it.path}}
    private fun token():String{
        serial++;access="access-$serial";refresh="refresh-$serial"
        return JSONObject().put("access_token",access).put("refresh_token",refresh).put("expires_in",lifetime)
            .put("user",JSONObject().put("id",uid).put("created_at",java.time.Instant.now().toString()).put("user_metadata",metadata)).toString()
    }
    private fun reply(h:Hit):Pair<Int,String>{
        val p=h.path
        when{
            "grant_type=password" in p->return if(h.json.getString("password")=="right")200 to token() else 400 to """{"msg":"Invalid login credentials"}"""
            "grant_type=pkce" in p->return if(h.json.getString("auth_code")=="good-code-1")200 to token() else 400 to """{"msg":"invalid flow state"}"""
            "grant_type=refresh_token" in p->return if(h.json.getString("refresh_token")==refresh)200 to token() else 400 to """{"msg":"Invalid Refresh Token"}"""
            p=="/app/version.json"->return 200 to """{"code":$offered,"name":"9.9.0"}"""
            "/catalog_items" in p->return 200 to """[{"name":"로고 제작 (심플)","amount_krw":55000,"min_qty":1,"step":1},{"name":"블로그 실명 배포","amount_krw":1200,"min_qty":1,"step":1}]"""
        }
        if(h.auth!="Bearer $access")return 401 to """{"message":"JWT expired"}"""
        return when{
            "/consent_logs" in p && h.method=="GET"->200 to if(consents)"""[{"id":"1"}]""" else "[]"
            "/consent_logs" in p->{consents=true;201 to ""}
            "/cash_transactions" in p->200 to """[{"balance_after":320000}]"""
            "/orders" in p->200 to JSONArray().put(JSONObject().put("product_name","블로그 실명 배포").put("amount_cash",12000).put("qty",10)
                .put("status","done").put("created_at","2026-12-20T18:03:11.123456+00:00")).toString()
            "/deliverables" in p->200 to JSONArray().put(JSONObject().put("id","w1").put("title","송도 맛집 원고 1차").put("content","첫 문단입니다.\n발행 주소 https://blog.naver.com/example/1 확인해 주세요.")
                .put("created_at","2026-12-21T01:00:00+00:00")).toString()
            "my_referral" in p->200 to """{"code":"ABCDEF1234","joins":0}"""
            "referral_available" in p->200 to "true"
            "submit_inquiry" in p->200 to "\"Q1227-AB12\""
            "/storage/" in p->200 to "{}"
            "/rpc/place_order" in p->orderError?.let{400 to """{"message":"$it"}"""}?:(200 to "\"99999999-2222-4333-8444-555555555555\"")
            else->200 to "{}"
        }
    }
    override fun close()=server.close()
}
