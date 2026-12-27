package kr.ai.selfmarketing.ark

import android.app.Activity
import android.app.Application
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import org.json.JSONObject
import java.security.KeyStore
import java.security.MessageDigest
import java.security.SecureRandom
import java.util.Base64
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/** The password is never kept: only the server-issued tokens are. */
class Session(val id:String,val token:String,val refresh:String,val until:Long){
    val stale get()=System.currentTimeMillis()>until-60_000
}

/** Keeps the renewal token, encrypted with a key that never leaves this phone's keystore. */
class SessionVault(app:Application){
    private val prefs=app.getSharedPreferences("session-v1",0)
    private fun key():SecretKey {
        val store=KeyStore.getInstance("AndroidKeyStore").apply{load(null)}
        (store.getKey(ALIAS,null) as? SecretKey)?.let{return it}
        return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore").run{
            init(KeyGenParameterSpec.Builder(ALIAS,KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build())
            generateKey()
        }
    }
    /** Best effort: without a working keystore the member simply signs in again next time. */
    fun save(s:Session){
        runCatching{
            val c=Cipher.getInstance(MODE).apply{init(Cipher.ENCRYPT_MODE,key())}
            val sealed=c.doFinal(JSONObject().put("id",s.id).put("r",s.refresh).toString().toByteArray())
            prefs.edit().putString("s",Base64.getEncoder().encodeToString(c.iv+sealed)).apply()
        }.onFailure{clear()}
    }
    fun load():Session? {
        val raw=prefs.getString("s",null)?:return null
        return runCatching{
            val all=Base64.getDecoder().decode(raw)
            val c=Cipher.getInstance(MODE).apply{init(Cipher.DECRYPT_MODE,key(),GCMParameterSpec(128,all,0,IV))}
            val o=JSONObject(String(c.doFinal(all,IV,all.size-IV)))
            Session(o.getString("id"),"",o.getString("r"),0)
        }.onFailure{clear()}.getOrNull()
    }
    fun clear()=prefs.edit().remove("s").apply()
    private companion object{const val ALIAS="ark-session";const val MODE="AES/GCM/NoPadding";const val IV=12}
}

// --- Kakao / Naver login ------------------------------------------------------------
// The browser returns a one-time code through /auth/callback/ on the site. The code is
// useless without the secret (PKCE verifier) that never leaves this phone.

enum class Social(val id:String,val label:String,val extra:String=""){
    // Same scopes as the website: nickname and account email only.
    KAKAO("kakao","카카오","&scope=profile_nickname%20account_email"),
    NAVER("custom:naver","네이버")
}
const val LOGIN_RETURN="https://selfmarketing.ai.kr/auth/callback/"
private fun ByteArray.url64()=Base64.getUrlEncoder().withoutPadding().encodeToString(this)
fun newVerifier()=ByteArray(32).also{SecureRandom().nextBytes(it)}.url64()
fun challenge(verifier:String)=MessageDigest.getInstance("SHA-256").digest(verifier.toByteArray()).url64()
fun loginUrl(api:String,p:Social,verifier:String)=api+"/auth/v1/authorize?provider="+java.net.URLEncoder.encode(p.id,"UTF-8")+
    "&redirect_to="+java.net.URLEncoder.encode(LOGIN_RETURN,"UTF-8")+"&code_challenge="+challenge(verifier)+"&code_challenge_method=s256"+p.extra
/** The login code in marketingark://login?code=…, or null for anything else. */
fun loginCode(uri:String?):String? = uri?.let{Regex("marketingark://login/?[?]code=([A-Za-z0-9._-]{8,200})").matchEntire(it)?.groupValues?.get(1)}

/** Opens a page in the default browser's in-app tab (a plain browser window where tabs aren't supported). */
fun browserTab(url:String)=Intent(Intent.ACTION_VIEW,Uri.parse(url)).putExtras(Bundle().apply{putBinder("android.support.customtabs.extra.SESSION",null)})

/** Receives the browser's return, closes it and hands the code to the running app. */
class LoginReturnActivity:Activity(){
    override fun onCreate(savedInstanceState:Bundle?){
        super.onCreate(savedInstanceState)
        startActivity(Intent(this,MainActivity::class.java).setData(intent?.data)
            .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP))
        finish()
    }
}
