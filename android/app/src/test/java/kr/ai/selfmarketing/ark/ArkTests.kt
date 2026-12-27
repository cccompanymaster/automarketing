package kr.ai.selfmarketing.ark

import org.junit.Assert.*
import org.junit.Test
import java.time.LocalDate
import java.time.YearMonth

class ArkTests {
    private val c=Campaign("x", LocalDate.of(2026,12,23),"퍼포먼스","블로그",100000,500000,40,10)
    @Test fun marginAndSales(){
        assertEquals(100000L,c.net)
        assertEquals(250000L,c.breakEven)
        assertEquals("500%",c.roas)
        assertEquals(10000L,c.cpa)
        assertEquals(4L,c.copy(cost=1,margin=33).breakEven)
    }
    @Test fun limits(){
        assertNotNull(Campaign.error("a","0","0","0","0"))
        assertNotNull(Campaign.error("a","0","2","50","1"))
        assertNotNull(Campaign.error("a","1000","0","101","1"))
        assertNull(Campaign.error("a","1000","0","100","0"))
        assertEquals(null,c.copy(orders=0).cpa)
        assertEquals(-100000L,c.copy(revenue=0).net)
    }
    @Test fun weighted(){
        val data=listOf(c,c.copy(cost=400000),c.copy(day=c.day.minusMonths(1)))
        assertEquals("200%",Summary(data.inMonth(YearMonth.of(2026,12))).roas)
        assertEquals("—",Summary(emptyList()).roas)
    }
    @Test fun forms(){
        val p=Product("로고","디자인","","",50000,1,1,"","", listOf(Field("url","주소","url",true,"",emptyList())))
        assertNotNull(p.check(emptyMap()))
        assertNotNull(p.check(mapOf("url" to "invalid")))
        assertNull(p.check(mapOf("url" to "https://selfmarketing.ai.kr/")))
        assertEquals("[주소] https://selfmarketing.ai.kr",p.request(mapOf("url" to "https://selfmarketing.ai.kr","unused" to "unused")))
    }
    @Test fun packs(){
        assertEquals(149000,cashPacks["ark_cash_149000"])
        assertEquals(163900,cashPacks.getValue("ark_cash_149000")*11/10)
        assertEquals(7,cashPacks.size)
    }
    @Test fun serverTimes(){
        for(t in listOf("2026-12-20T18:03:11.123456+00:00","2026-12-20T18:03:11+00:00","2026-12-20T18:03:11Z"))assertEquals("2026-12-21",seoulDay(t))
    }
    @Test fun loginCodes(){
        assertEquals("a1b2c3d4-0000-4000-8000-000000000000",loginCode("marketingark://login?code=a1b2c3d4-0000-4000-8000-000000000000"))
        for(bad in listOf(null,"","marketingark://login","marketingark://login?code=","https://login?code=a1b2c3d4e5","marketingark://login?code=a1b2c3d4e5&x=1"))assertNull(loginCode(bad))
        // RFC 7636 appendix B.
        assertEquals("E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM",challenge("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"))
        assertNotEquals(newVerifier(),newVerifier());assertTrue(newVerifier().length>=43)
        assertTrue(loginUrl("https://x.supabase.co",Social.NAVER,"v").contains("provider=custom%3Anaver&redirect_to=https%3A%2F%2Fselfmarketing.ai.kr%2Fauth%2Fcallback%2F&"))
    }
    private val influencer=Product("인플루언서","홍보","","",49900,1,1,"1건","",listOf(
        Field("category","카테고리","radio",true,"",listOf("없음","지정"),addOn=AddOn("지정",20000,"카테고리 지정")),
        Field("categoryName","희망 카테고리","text",true,"",emptyList(),showIf=ShowIf("category","지정")),
        Field("media","언론사","select",false,"",listOf("일반|서울신문"))))
    @Test fun conditionalFieldsAndAddOns(){
        val plain=mapOf("category" to "없음","categoryName" to "남은 값")
        assertNull(influencer.check(plain));assertEquals("인플루언서" to 49900L,influencer.variant(plain))
        assertEquals("[카테고리] 없음",influencer.request(plain))
        val picked=mapOf("category" to "지정","media" to "일반|서울신문")
        assertTrue(influencer.check(picked)!!.contains("희망 카테고리"))
        assertNull(influencer.check(picked+("categoryName" to "푸드")))
        assertEquals("인플루언서 + 카테고리 지정" to 69900L,influencer.variant(picked))
        assertTrue(influencer.request(picked).endsWith("[언론사] 서울신문 (일반)"))
        val live=listOf(influencer).priced(mapOf("인플루언서" to LivePrice(50000,2,2),"인플루언서 + 카테고리 지정" to LivePrice(75000,2,2))).single()
        assertEquals(75000L,live.variant(picked).second);assertFalse(live.accepts(3));assertTrue(live.accepts(4))
        assertTrue(listOf(influencer).priced(mapOf("다른 상품" to LivePrice(1,1,1))).isEmpty())
        assertEquals(1,listOf(influencer).priced(emptyMap()).size)
    }
    @Test fun fileRules(){
        assertNull(fileProblem("원고.hwpx",1000,0));assertNull(fileProblem("사진.JPG",FILE_MAX_BYTES.toLong(),19))
        assertNotNull(fileProblem("a.exe",10,0));assertNotNull(fileProblem("a.jpg",FILE_MAX_BYTES+1L,0));assertNotNull(fileProblem("a.jpg",1,20))
    }
}
