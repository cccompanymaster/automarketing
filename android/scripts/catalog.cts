import { orderFormFor } from "../../src/lib/orderForms"
import { PRICING } from "../../src/lib/pricing"
import { CONSENT_DOC_VERSION } from "../../src/lib/consents"
import { MARKETING } from "../../src/lib/legal"
import { writeFileSync } from "node:fs"
import { join } from "node:path"

// Left out on purpose: reward traffic, reviews, purchases, followers and ranking guarantees (Google Play
// does not allow apps that sell them) and products that need an account password. They stay on the website.
const catalog = [
  ["반응형 홈페이지 제작 (퀄리티형)","디자인","web_mobile","모바일 반응형 · 기본 SEO · 1년 호스팅"],
  ["로고 제작 (심플)","디자인","creative","온라인과 매장에 함께 쓰는 심플 로고"],
  ["블로그용 원고 작성","콘텐츠","editorial","주제와 방향을 담은 블로그 글"],
  ["카페 원고 작성 대행","콘텐츠","storefront","가게의 특색을 담은 카페 게시글용 원고"],
  ["전문가 칼럼·인터뷰 콘텐츠","콘텐츠","consultation","전문성을 알리는 인터뷰와 칼럼"],
  ["스토리(숏폼) 영상 제작","콘텐츠","social_video","가게를 소개하는 짧은 세로 영상"],
  ["원고 대필","콘텐츠","planning","보도자료로 바로 쓰는 기사 형식 원고"],
  ["이미지 제작","콘텐츠","creative","기사와 게시글에 어울리는 대표 이미지"],
  ["원고 대필 + 이미지 제작","콘텐츠","editorial","보도자료 원고와 대표 이미지를 한 번에"],
  ["블로그 실명 배포","홍보","reviews","준비한 원고를 실명 블로그에 게시"],
  ["블로그 최적 배포","홍보","analytics","운영 이력이 쌓인 블로그에 원고 게시"],
  ["블로그 최적 배포 (병원·법률·금융)","홍보","consultation","전문 업종 원고를 맞는 블로그에 게시"],
  ["공식 인플루언서 블로그 배포 (준최적)","홍보","social_video","네이버 공식 인플루언서 블로그에 게시"],
  ["공식 인플루언서 블로그 배포 (최적)","홍보","ads","활동이 활발한 공식 인플루언서 블로그에 게시"],
  ["보도자료 언론 송출 (일반)","홍보","commerce","원하는 언론사에 우리 가게 소식 송출"],
  ["플레이스 메타데이터 기반 SEO 전문 세팅","검색","local_search","업체 정보와 키워드 구조 점검"],
  ["AI 검색 최적화(AEO) 기본 세팅","검색","ads","질문과 답변 구조로 사업 정보 정리"],
  ["AI 인용 모니터링 리포트","검색","analytics","AI 답변 속 우리 가게 노출 현황 점검"]
].map(([name,category,pic,summary])=>{
  // The app can't charge yet and Google Play doesn't allow pointing to another payment, so those sentences stay on the website.
  const forApp=(s="")=>s.split(/(?<=[.요]) /).filter(t=>!/충전|부가세/.test(t)).join(" ")
  const item=PRICING.flatMap(g=>g.items).find(i=>i.name===name)
  if(!item?.amountKrw || item.inquiry || item.daily)throw Error(name)
  const form=orderFormFor(name)
  const fields=form?.fields??[]
  if(fields.some(f=>f.type==="secret"))throw Error(name)
  return {name,category,pic,summary,amount:item.amountKrw,minimum:item.minQty??1,step:item.step??1,unit:item.unit||"",note:forApp(item.note),notices:(form?.notices??[]).map(forApp).filter(Boolean),fields:[...fields,{key:"note",type:"textarea",label:form?.note?.label??"추가 요청사항",required:form?.note?.required??!form,placeholder:form?.note?.placeholder??"담당자에게 전할 내용을 적어 주세요.",...(form?.note?.maxLength?{max:form.note.maxLength}:{})}]}
})
writeFileSync(join(__dirname, "../app/src/main/assets/catalog.json"),JSON.stringify(catalog,null,1))
// Consent screen for members who first join through Kakao/Naver in the app.
writeFileSync(join(__dirname, "../app/src/main/assets/legal.json"),JSON.stringify({version:CONSENT_DOC_VERSION,
  marketing:MARKETING.sections.map(s=>s.heading+"\n"+s.body.map(b=>"• "+b).join("\n")).join("\n\n")},null,1))
console.log(catalog.map(item=>[item.name,item.amount,item.minimum]))
