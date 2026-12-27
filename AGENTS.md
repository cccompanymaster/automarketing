<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# 셀프마케팅 플랫폼 — 랜딩 & 가입 퍼널

소상공인·온라인 셀러·매장 운영자를 위한 셀프 마케팅 플랫폼의 **랜딩 + 가입 퍼널**.
백엔드(광고/순위/검색량/결제/인증)는 이번 범위가 아니며 모두 **stub** 입니다. UI 텍스트는 한국어, 코드/주석은 영어.

## 로드맵 (구조 설계 시 반드시 고려)

- **결제 기능 예정**: 크레딧 충전·광고비 정산·환급 지급. 결제 관련 UI 데이터는
  `src/lib/payments.ts`를 단일 진입점으로 사용 (실 API 교체 시 한 파일만 변경).
  stub 지점은 `// TODO(payment):` 주석.
- **안드로이드 앱**: `android/`(출시 준비 중, `android/README.md`). 웹과 동일한 백엔드 API를 공유하는 API-first 구조 유지.
  비즈니스 로직·데이터 fetch는 컴포넌트가 아닌 `src/lib/*`에 두어 재사용 가능하게 할 것.

## 기술 스택

- Next.js 16 (App Router) + TypeScript, `src/` 디렉터리, `@/*` alias
- Tailwind CSS v4 (CSS 기반 설정, `src/app/globals.css`)
- 폰트: Pretendard (CDN, system-ui 폴백) — `src/app/layout.tsx`
- 토스트: sonner
- 추적: GA4 gtag.js 직접 로드 + 광고 픽셀(네이버·Meta·카카오·당근)은 `src/lib/adPixels.ts`가 코드로 로드(GTM은 기본 꺼짐) + `dataLayer` push. 유입 경로는 `src/lib/attribution.ts`(가입 user_metadata.source·웹훅 문의에 첨부). ID는 `src/lib/trackingIds.ts`(프로덕션 빌드만 로드, CSP·개인정보처리방침이 ID를 따라감, `docs/ANALYTICS_SETUP.md`)

## 라우팅

| 경로 | 설명 |
|---|---|
| `/` | 스토리텔링 랜딩 (히어로 → 공감 → 다크 브릿지 → 고객여정 챕터 3 → 확인 가능한 사실(상품 수·계산기 수·약관) → 서비스 그리드(그룹 2+단독) → FAQ → 프로세스 → CTA) |
| `/start` | 신규/기존 분기 → 4단계 스토리 온보딩 → 가입/로그인. `?service=<slug>`로 상품 컨텍스트 유지(가입/로그인 후 해당 단가 앵커로 이동) |
| `/services/[slug]` | 상품 상세 (스토리: 불편→해결→이럴땐이렇게 + 절차·비용·조건·준비자료 + `QuickOrder` 바로 주문(해당 상품 단가 행 → 주문창·충전, 하단 고정 바). 게스트는 `/start?service=&buy=`로 온보딩 생략 가입 후 주문창 자동 오픈). 15개 상품 slug + 그룹 `place-map`, `blog-pack`(탭, URL 해시 딥링크) |
| `/pricing` | 공개 스토어(검색·카테고리·URL 상태). 게스트도 열람·색인 가능, 주문하기는 `/start?signup=1&next=/store/<id>/?buy=<행>`로 바로 가입 후 복귀. 게스트 전용 "회원가입 전 마케팅 상담하기!" 카드 |
| `/mypage` | 지갑·주문·컨펌요청(산출물 승인/수정요청). 미인증 시 `/start` 리다이렉트 |
| `/admin` | 관리자 대시보드(관리자 = DB `admin_users` — 회원 탭에서 지정·해제, `NEXT_PUBLIC_ADMIN_EMAILS`는 첫 관리자용 대체. 화면 판별은 `useIsAdmin`, 로그인 시 관리자는 여기로) — 탭(`#orders` 등): 대시보드(처리할 일·매출·예상 순이익·14일 추이·상품별 매출, `admin_dashboard` RPC) / 주문(상태 변경) / 충전·입금(충전별 보너스 캐시 1회 `admin_grant_charge_bonus`) / 문의 / 회원 / 산출물 / 상품·마진(실비는 관리자 전용 `product_costs` 테이블 — 코드에 넣지 말 것) / 콘텐츠(예약 원고 읽기·수정, 대기 주제) / 바로가기 |
| `/tools/blog-writer` | AI 원고 작성 도구 (1건 500캐시) |
| `/auth/callback` | 카카오·네이버 로그인 복귀 지점 → 가입 전 보던 페이지로 이동 (`docs/SOCIAL_LOGIN.md`). `?code=`로 오면 앱에서 시작한 로그인이므로 `src/lib/appLogin.ts`가 앱으로 돌려보냄 |
| `/tools/`, `/delivery/`, `/tools/<slug>/` | 자영업자 무료 계산기 26종 허브·페이지 (`docs/CALCULATORS.md`). 계산은 `src/lib/calc/*` 순수 함수 + 테스트, 요율은 `src/lib/calc/rates/*`(출처·확인일·basis), 입력값은 서버 미전송, 댓글만 Supabase RPC |
| `/tools/rates/` | 2026년 자영업자 기준값 데이터 페이지 (rates 설정에서 생성, Dataset LD) |
| `/blog/`, `/blog/<slug>/`, `/feed.xml` | 사장님 블로그 — `content/blog/*.md` (frontmatter 단일 소스 → 화면·JSON-LD·RSS·사이트맵·llms.txt). 발행 게이트 = `npm test`. 예약 원고는 저장소가 아닌 DB `content_posts`(관리자 전용)에 두고 배포 때 `scripts/sync-posts.ts`가 공개일 된 글만 받음. 운영 절차 `docs/CONTENT.md` |
| `/llms.txt` | AI용 사이트 안내 (카탈로그·기준값·블로그에서 자동 생성) |
| `/account-deletion/` | 회원 탈퇴 신청(비로그인 가능, Google Play 계정 삭제 주소). 관리자 → 문의로 접수하고, 처리는 관리자 → 회원 → 가입일 아래 ⋯ → 탈퇴 처리(`src/lib/memberWithdrawal.ts`, 서버 규칙 `supabase/member_withdrawal.sql`). Supabase에서 회원을 바로 지우면 5년 보관 대상인 충전·주문 기록까지 함께 삭제되니 금지. 회원에게 보이는 링크는 마이페이지 계정 설정 맨 아래 한 곳(작게 두되 없애거나 단계를 늘리지 말 것 — 전자상거래법·Google Play) |
| `/app/`, `/app/terms/`, `/app/privacy/`, `/app/account-deletion/`, `/app/version.json` | 안드로이드 설치 안내 / 앱이 여는 메뉴 없는 사본(noindex) / 직접 설치한 앱에 새 버전을 알리는 파일(`src/lib/arkInstall.ts`). 앱에서 여는 페이지에는 주문·충전으로 가는 링크를 넣지 말 것 — Google Play 결제 정책 |
| `/terms`, `/privacy` | 약관/방침 (단독 페이지 + `LegalModal` 모달 공용) |

## 주요 파일

- `src/lib/analytics.ts` — `track(event, params)`. `dataLayer.push` + GA4 이벤트 전송, 개발 서버에서는 콘솔 폴백
- `src/lib/products.ts` — 15개 상품 + 그룹 2종(place-map, blog-pack) 카탈로그, `LANDING_CARDS`
- `src/lib/pricing.ts` — 주문 가능 단가표(그룹·행·amountKrw). 상세/스토리 가격과 반드시 동기화. `productPricingItems(slug)`로 상품별 행(상세페이지 바로 주문)
- `src/lib/productStories.ts` — 상품별 스토리(불편 3·해결 3·시나리오 3)
- `src/lib/productVisuals.ts` — 스토어 상품별 대표 비주얼(일러스트 종류·위에 얹는 문구)·플랫폼 칩·OG 이미지 경로. 그림은 `public/illustrations/`(글자 없음), 문구는 `ProductVisual`이 실제 텍스트로 얹음
- `src/lib/storeFaq.ts` — `/store/<id>/` FAQ. 페이지에 이미 있는 데이터(가격·최소 주문·준비 자료·조건)로만 답을 조립
- `src/lib/deliverables.ts` — 산출물 컨펌 도메인(관리자 업로드→고객 승인/수정요청)
- `src/lib/company.ts` — 푸터 사업자 정보 (더미값)
- `src/lib/legal.ts` — 약관/방침 본문 (모달·페이지 공용)
- `src/lib/profile.ts` — 회원 내 정보(이름·휴대폰·생년월일·연령대·성별). 소셜 가입 시 자동 채움, user_metadata.profile에 수정본 저장
- `src/lib/payments.ts` — 결제 단일 진입점 (PortOne 키 없으면 stub, 적립은 서버 웹훅 전용)
- `src/lib/bankCharge.ts` — 무통장입금 충전 신청(+현금영수증/세금계산서 요청), 관리자 입금 확인 → 서버 적립. 계좌는 `company.ts` `bankAccount`
- `src/lib/bankAuto.ts` — 입금 자동 확인(케이뱅크 앱 알림 → 휴대폰 MacroDroid → Edge Function `bank-deposit` → 금액+입금자명 코드가 맞으면 적립). 서버 규칙은 `supabase/bank_auto_confirm.sql`, 운영 절차 `docs/BANK_AUTO_CONFIRM.md`
- `android/scripts/catalog.cts` — 앱 상품·동의 문서 버전을 웹 자료에서 생성(`npx tsx`). 상품 단가·신청서·`CONSENT_DOC_VERSION`을 바꾸면 다시 실행할 것(`androidApp.test.ts`가 확인)
- `src/components/AuthProvider.tsx` — 클라이언트 인증 컨텍스트 (stub). `hydrated` 플래그로
  세션 복원 완료를 알림 — 인증 기반 리다이렉트는 반드시 `hydrated`를 기다릴 것
- `src/app/robots.ts`, `src/app/sitemap.ts`, `src/app/not-found.tsx` — SEO/404
- 컴포넌트: `Landing`, `ServiceCard`, `AuthEntry`, `Onboarding`, `LoginForm`, `SignupForm`, `ConsentChecklist`, `ConsentGate`, `ProfileCard`, `SocialLoginButtons`, `LegalModal`, `SiteHeader`, `SiteFooter`, `SiteLogo`(로고 `public/brand/`), `TrackedCta`, `QuickOrder`(`tone="dark"`는 스토어 상세 전용), `ProductVisual`

## 전환 이벤트 (6종)

`cta_click`(`product_slug`), `onboarding_step_view`(`step`), `onboarding_complete`,
`signup_start`, `signup_complete`, `login_success`. 모두 GA4 이벤트 + `dataLayer` push, 개발 서버에서는 콘솔 확인 가능.

## 환경 변수 / Stub

`.env.example` 참고 (GTM/GA4/Pixel/카카오/API URL placeholder). `.env.local`에 실제 값 주입.
Stub 지점은 `// TODO(backend):` 주석 표시. Supabase 키(NEXT_PUBLIC_SUPABASE_URL/ANON_KEY) 주입 시
실제 인증·캐시·주문·산출물로 자동 전환 (`supabase/schema.sql` + Edge Functions).

## 명령어

```bash
npm run dev    # 개발 서버
npm run build  # 프로덕션 빌드 (검증 완료)
npm run lint   # ESLint (clean)
npm test       # vitest — 계산기 함수 테스트 + 블로그 발행 게이트
```
