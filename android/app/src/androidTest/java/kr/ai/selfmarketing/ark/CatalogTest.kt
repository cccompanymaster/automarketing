package kr.ai.selfmarketing.ark

import android.app.Application
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.ext.junit.runners.AndroidJUnit4
import org.junit.*
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class CatalogTest {
    @Test fun allFormsHaveValidPaths() {
        val app=InstrumentationRegistry.getInstrumentation().targetContext.applicationContext as Application
        val catalog=products(app)
        check(catalog.size==9 && catalog.map { it.name }.toSet().size==9)
        check(catalog.single{it.name.startsWith("반응형 홈페이지")}.price==149000L)
        for(p in catalog) {
            check(p.price>0 && p.min>=1 && p.step>=1 && p.fields.any{it.required})
            check(p.fields.map { it.key }.toSet().size==p.fields.size)
            val values=p.fields.filter{it.required}.associate { f->
                f.key to when(f.type){
                    "radio","select"->f.choices.first()
                    "url"->"https://example.com/"
                    "text","textarea"->"테스트 자료"
                    else->error("unsupported field")
                }
            }
            check(p.check(values)==null)
            for(key in values.keys)check(p.check(values-key)!=null)
            for(f in p.fields.filter{it.choices.isNotEmpty()})check(p.check(values+(f.key to "unknown"))!=null)
            check(values.values.all { p.request(values).contains(it) })
        }
    }
}
