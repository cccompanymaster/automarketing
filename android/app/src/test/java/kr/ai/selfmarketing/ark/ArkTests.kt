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
}
