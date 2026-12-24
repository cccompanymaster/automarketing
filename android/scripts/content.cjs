// Build the offline edition from the site's published materials only.
const fs=require('node:fs'), path=require('node:path'), matter=require('gray-matter'), sharp=require('sharp')
const site=path.resolve(__dirname,'../..'), res=path.join(__dirname,'../app/src/main/res')
const pick=[
['홍보 기획','ads','ad-copy-writing','한 줄로 가게를 소개하는 법'],
['성과 분석','analytics','marketing-metrics-glossary','클릭률과 전환율, 무엇부터 볼까?'],
['매장 운영','restaurant','delivery-app-menu-optimization','주문을 부르는 배달 메뉴판'],
['콘텐츠','creative','place-cover-photo-guide','첫인상을 결정하는 가게 대표 사진'],
['홍보 기획','planning','store-promotion-planning','할인 행사 전 확인할 숫자들'],
['콘텐츠','editorial','blog-post-writing-guide','끝까지 읽히는 블로그 글 쓰기'],
['매장 운영','reviews','review-reply-guide','다시 찾고 싶은 가게의 리뷰 답글'],
['성과 분석','tax','sales-data-basics','매출이 줄었다면 살펴볼 지표'],
['홍보 기획','storefront','store-brand-basics','우리 가게만의 분위기 만들기'],
['콘텐츠','social-video','shortform-video-guide','휴대폰으로 가게 영상 찍기'],
['성과 분석','analytics','utm-link-guide','어디서 들어온 손님인지 알아보는 법'],
['매장 운영','consultation','customer-complaint-response','고객 불만에 차분하게 대응하는 법'],
['홍보 기획','planning','content-calendar-guide','한 달 콘텐츠 달력 짜기'],
['콘텐츠','creative','blog-photo-guide','직접 찍은 사진으로 블로그 채우기'],
['매장 운영','restaurant','waiting-line-management','대기 줄을 관리하는 방법'],
['성과 분석','reviews','customer-feedback-survey','손님에게 물어볼 질문 고르기'],
['홍보 기획','local-search','local-partnership-marketing','동네 가게와 함께 홍보하기'],
['콘텐츠','web-mobile','instagram-profile-setup','인스타그램 프로필 정리하기'],
['매장 운영','storefront','holiday-hours-notice','휴무일을 알리는 순서'],
['성과 분석','ads','marketing-report-review','광고 보고서에서 놓치기 쉬운 것들'],
['콘텐츠','commerce','product-detail-page-guide','상품 상세 페이지 구성하기'],
['매장 운영','consultation','inquiry-response-guide','문의를 예약으로 이어가는 답장'],
['홍보 기획','restaurant','rainy-day-marketing','비 오는 날 손님을 맞는 방법'],
['콘텐츠','editorial','owner-interview-content','사장님 이야기를 콘텐츠로 만들기']
]
const mkdir=d=>fs.mkdirSync(d,{recursive:true})
const clean=s=>s.replace(/\[([^\]]+)\]\([^)]+\)/g,'$1').replace(/\*\*|[~][~]|[ \x60]*\x60/g,'').replace(/<[^>]+>/g,'').trim()
const lib=pick.map(([category,pic,id,label])=>{
  const {data,content}=matter.read(path.join(site,'content/column',id+'.md'))
  const date=new Date(data.datePublished).toISOString().slice(0,10)
  if(data.status!=='published'||date>new Date().toISOString().slice(0,10)||data.slug!==id)throw new Error(id)
  const lines=content.split(/\r?\n/).map(clean).filter(l=>l&&!/^\|[| :\-]+\|$/.test(l)&&l!=='---')
  const cutoff=lines.findIndex(s=>/^## (다음 단계|맡기고 싶다면|정기적으로 확인하고 싶다면|쓰기 어렵다면|글과 배포 비용)/.test(s))
  if(cutoff>=0) lines.splice(cutoff)
  for(let i=lines.length-1;i>=0;i--){
    lines[i]=lines[i].replace(/다른 운영 가이드는.*$|다른 가이드는.*$/,'').trim()
    if(/마케팅방주|부가세 별도/.test(lines[i])||!lines[i])lines.splice(i,1)
  }
  if(lines.length<3) throw new Error(id)
  const name=pic.replaceAll('-','_')
  mkdir(path.join(res,'drawable-nodpi'))
  fs.copyFileSync(path.join(site,'public/assets/column-photos',pic+'-480.webp'),path.join(res,'drawable-nodpi',name+'.webp'))
  return {category,pic:name,id,label,date,title:data.title,answer:clean(data.answer),lines}
})
const assets=path.join(res,'../assets')
mkdir(assets)
fs.writeFileSync(path.join(assets,'articles.json'),JSON.stringify(lib,null,1))
const symbol=fs.readFileSync(path.join(site,'public/brand/symbol.svg'),'utf8')
const drawing=symbol.slice(symbol.indexOf('</title>')+8,symbol.indexOf('</svg>'))
const render=(content,w,h=w)=>sharp(Buffer.from('<svg width="'+w+'" height="'+h+'" xmlns="http://www.w3.org/2000/svg">'+content+'</svg>')).png()
const icon=(canvas,size,background=true)=>(background?'<rect width="100%" height="100%" fill="#063C34"/>':'')+'<g transform="translate('+((canvas-size)/2)+' '+((canvas-size)/2)+') scale('+size/64+')">'+drawing+'</g>'
async function run(){
  const store=path.resolve(__dirname,'../store');mkdir(store)
  await render(icon(512,363),512).toFile(path.join(store,'icon-512.png'))
  await render(icon(256,256,false),256).toFile(path.join(res,'drawable-nodpi/ark.png'))
  await render(icon(432,236,false),432).toFile(path.join(res,'drawable-nodpi/ark_foreground.png'))
  console.log('Article count',lib.length)
}
run().catch(e=>{console.error(e);process.exitCode=1})
