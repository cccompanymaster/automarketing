import { orderFormFor } from "../../src/lib/orderForms"
import { PRICING } from "../../src/lib/pricing"
import { writeFileSync } from "node:fs"
import { join } from "node:path"

const catalog = [
  ["반응형 홈페이지 제작 (퀄리티형)","디자인","web_mobile","모바일 반응형 · 기본 SEO · 1년 호스팅"],
  ["로고 제작 (심플)","디자인","creative","온라인과 매장에 함께 쓰는 심플 로고"],
  ["블로그용 원고 작성","콘텐츠","editorial","주제와 방향을 담은 블로그 글"],
  ["카페 원고 작성 대행","콘텐츠","storefront","가게의 특색을 담은 카페 게시글용 원고"],
  ["전문가 칼럼·인터뷰 콘텐츠","콘텐츠","consultation","전문성을 알리는 인터뷰와 칼럼"],
  ["스토리(숏폼) 영상 제작","콘텐츠","social_video","가게를 소개하는 짧은 세로 영상"],
  ["플레이스 메타데이터 기반 SEO 전문 세팅","검색","local_search","업체 정보와 키워드 구조 점검"],
  ["AI 검색 최적화(AEO) 기본 세팅","검색","ads","질문과 답변 구조로 사업 정보 정리"],
  ["AI 인용 모니터링 리포트","검색","analytics","AI 답변 속 우리 가게 노출 현황 점검"]
].map(([name,category,pic,summary])=>{
  const item=PRICING.flatMap(g=>g.items).find(i=>i.name===name)
  if(!item?.amountKrw || item.inquiry || item.daily)throw Error(name)
  const form=orderFormFor(name)
  const fields=form?.fields??[]
  if(fields.some(f=>f.type==="files" || f.type==="secret" || f.showIf || f.addOn || f.type==="checkbox"))throw Error(name)
  return {name,category,pic,summary,amount:item.amountKrw,minimum:item.minQty??1,step:item.step??1,unit:item.unit||"",note:item.note||"",notices:form?.notices??[],fields:[...fields,{key:"note",type:"textarea",label:form?.note?.label??"추가 요청사항",required:form?.note?.required??!form,placeholder:form?.note?.placeholder??"담당자에게 전할 내용을 적어 주세요."}]}
})
writeFileSync(join(__dirname, "../app/src/main/assets/catalog.json"),JSON.stringify(catalog,null,1))
console.log(catalog.map(item=>[item.name,item.amount,item.minimum]))
