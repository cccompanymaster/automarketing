package kr.ai.selfmarketing.ark

import java.math.BigDecimal
import java.math.RoundingMode
import java.time.LocalDate
import java.time.YearMonth

val channels = listOf("인스타그램", "블로그", "당근", "카카오", "플레이스", "기타")
val prompts = listOf("영업시간과 휴무일 확인하기", "오늘의 대표 사진 한 장 올리기", "새 문의와 리뷰에 답하기")
data class Campaign(
    val id: String,
    val day: LocalDate,
    val name: String,
    val channel: String,
    val cost: Long,
    val revenue: Long,
    val margin: Int,
    val orders: Int?
) {
    val contribution get() = revenue * margin / 100
    val net get() = contribution - cost
    val breakEven get() = (cost * 100 + margin - 1) / margin
    val roas get() = rate(revenue, cost)
    val cpa get() = orders?.takeIf { it > 0 }?.let { cost / it }
    companion object {
        fun error(name: String, cost: String, revenue: String, margin: String, count: String): String? = when {
            name.isBlank() -> "캠페인 이름을 입력해 주세요."
            name.trim().length > 40 -> "캠페인 이름은 40자까지 입력할 수 있어요."
            cost.toLongOrNull() !in 1L..99_999_999_999L -> "광고비는 1원 이상 입력해 주세요."
            revenue.toLongOrNull() !in 0L..99_999_999_999L -> "광고 매출을 입력해 주세요. 매출이 없으면 0을 넣어 주세요."
            margin.toIntOrNull() !in 1..100 -> "마진율은 1~100 사이의 정수로 입력해 주세요."
            count.isNotBlank() && count.toIntOrNull() !in 0..99_999_999 -> "주문 수를 확인해 주세요."
            else -> null
        }
    }
}
fun rate(part: Long, total: Long): String = if (total <= 0L) "—" else
    BigDecimal.valueOf(part).multiply(BigDecimal.valueOf(100)).divide(BigDecimal.valueOf(total), 1, RoundingMode.HALF_UP)
        .stripTrailingZeros().toPlainString() + "%"
data class PlanItem(val id: String, val text: String, val done: Boolean)
data class Summary(val entries: List<Campaign>) {
    val cost = entries.sumOf { it.cost }
    val revenue = entries.sumOf { it.revenue }
    val net = entries.sumOf { it.net }
    val roas = rate(revenue,cost)
    val byChannel = entries.groupBy { it.channel }.mapValues { (_, items) -> items.sumOf { it.cost } }.toList().sortedByDescending { it.second }
}
fun List<Campaign>.inMonth(month: YearMonth) = filter { YearMonth.from(it.day) == month }.sortedByDescending { it.day }
data class Read(val id:String, val label:String, val title:String, val answer:String, val date:String,
                val category:String, val pic:String, val lines:List<String>)
