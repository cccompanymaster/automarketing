package kr.ai.selfmarketing.ark
import org.junit.Assert.*
import org.junit.Test

class InvitationTests {
    @Test fun sharesOnlyAnApprovedCode(){
        assertTrue(invitation("ABCDEF1234").endsWith("/app/#r=ABCDEF1234"))
        for(code in listOf(null,"also text","ABCDEF1234&x")) {
            assertTrue(invitation(code).endsWith("/app/"))
            assertFalse(invitation(code).contains("1,000P"))
        }
    }
    @Test fun coversShortfall(){
        assertEquals("ark_cash_10000",recommendedPack(0))
        assertEquals("ark_cash_149000",recommendedPack(149000))
        assertEquals("ark_cash_149000",recommendedPack(100001))
        assertEquals("ark_cash_300000",recommendedPack(500000))
    }
    @Test fun noHiddenUrlTruncation(){
        val p=Product("제작","디자인","","",50000,1,1,"","",listOf(Field("url","주소","url",true,"",emptyList())))
        val link="https://example.com/".padEnd(300,'a')
        assertNull(p.check(mapOf("url" to link)))
        assertNotNull(p.check(mapOf("url" to link+"x")))
    }
}
