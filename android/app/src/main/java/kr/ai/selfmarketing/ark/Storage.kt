package kr.ai.selfmarketing.ark

import android.app.Application
import androidx.compose.runtime.*
import androidx.lifecycle.AndroidViewModel
import org.json.JSONArray
import org.json.JSONObject
import java.time.LocalDate
import java.time.YearMonth
import java.util.UUID

private fun JSONArray.items() = List(length()) { getJSONObject(it) }
private fun JSONObject.entry() = Campaign(getString("i"), LocalDate.parse(getString("d")),
    getString("n"),getString("ch"),getLong("c"),getLong("r"),getInt("m"),optInt("o",-1).takeIf{it>=0})
private fun Campaign.json() = JSONObject().put("i",id).put("d",day.toString()).put("n",name).put("ch",channel)
    .put("c",cost).put("r",revenue).put("m",margin).put("o",orders)

class ArkModel(app:Application):AndroidViewModel(app) {
    private val prefs = app.getSharedPreferences("ark-v1",0)
    val articles = app.assets.open("articles.json").bufferedReader().use {input ->
        JSONArray(input.readText()).items().map { a ->
            val lines=a.getJSONArray("lines")
            Read(a.getString("id"),a.getString("label"),a.getString("title"),a.getString("answer"),
                a.getString("date"),a.getString("category"),a.getString("pic"),List(lines.length()){lines.getString(it)})
        }
    }
    var today by mutableStateOf(LocalDate.now())
        private set
    var month by mutableStateOf(YearMonth.from(today))
    var entries by mutableStateOf(JSONArray(prefs.getString("entries","[]")).items().map { it.entry() })
        private set
    var saved by mutableStateOf(prefs.getStringSet("saved",emptySet()).orEmpty().toSet())
        private set
    private fun listFor(date:LocalDate):List<PlanItem> {
        val s=prefs.getString("plan-$date",null)
        return if (s==null) prompts.mapIndexed { i,t->PlanItem("default-$i",t,false) }
        else JSONArray(s).items().map { PlanItem(it.getString("id"),it.getString("text"),it.getBoolean("done")) }
    }
    var plan by mutableStateOf(listFor(today))
        private set
    fun checkDate() {
        val now=LocalDate.now()
        if (today==now) return
        if (month==YearMonth.from(today)) month=YearMonth.from(now)
        today=now
        plan=listFor(today)
    }
    fun changePlan(items:List<PlanItem>) {
        plan=items
        val arr=JSONArray(items.map{ JSONObject().put("id",it.id).put("text",it.text).put("done",it.done) })
        prefs.edit().putString("plan-$today",arr.toString()).apply()
    }
    fun addTask(name:String) {
        if(name.isNotBlank())changePlan(plan+PlanItem(UUID.randomUUID().toString(),name.trim(),false))
    }
    fun bookmark(id:String) {
        saved=if(id in saved)saved-id else saved+id
        prefs.edit().putStringSet("saved",saved).apply()
    }
    private fun replace(items:List<Campaign>) {
        entries=items
        prefs.edit().putString("entries",JSONArray(items.map{it.json()}).toString()).apply()
    }
    fun upsert(c:Campaign) {
        month=YearMonth.from(c.day)
        replace(listOf(c)+entries.filterNot{it.id==c.id})
    }
    fun remove(id:String)=replace(entries.filterNot{it.id==id})
    fun clearAll(){
        prefs.edit().clear().apply()
        entries=emptyList()
        saved=emptySet()
        month=YearMonth.from(today)
        plan=listFor(today)
    }
}
