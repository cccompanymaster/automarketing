# 마케팅방주 Android

2026년 12월 27일 기준 출시 후보 1.1.0(3)입니다. 홈페이지에서 내려받는 파일은 아직 1.0.1(2)입니다. Google Play에 공개되지 않았습니다. Android 8.0부터 지원하고 Android 16(API 36)을 대상으로 빌드합니다. 패키지명은 kr.ai.selfmarketing.ark입니다. Play에서 이 이름의 등록 가능 여부는 아직 확인되지 않았습니다.

## 설치 및 확인

- MarketingArk-test.apk는 Android 기기 직접 설치용입니다. Google Play 상품 등록 전이라 신규 충전은 비활성화했습니다. 운영 회원 서비스에 연결되며, 보유 캐시로 주문을 확정하면 실제 주문이 접수되고 캐시가 차감될 수 있습니다. 둘러볼 때는 최종 주문 확정을 누르지 마세요.
- MarketingArk-internal.aab는 조직 계정 생성 후 내부 테스트에 사용할 후보입니다. Play 앱 서명은 아직 등록 전입니다. Play 발급 서명과 직접 설치 서명이 달라지면 기존 설치본 삭제가 필요합니다. 삭제 전에 기기 내 기록을 보존하세요.
- 상품 18종의 신청서를 구현했습니다. 신청서와 상품 목록은 웹과 같은 자료(`scripts/catalog.cts`)에서 만들고, 가격·최소 수량·판매 여부는 앱을 열 때 서버에서 다시 받습니다. 트래픽·리뷰·가구매·팔로워·순위 보장 상품은 Google Play 정책상 심사 거절 위험이 커서, 계정 비밀번호가 필요한 이웃 추가 상품은 보안 때문에 제외했습니다. 웹에서 한 주문은 앱의 주문 내역에도 보입니다.
- 카카오·네이버·이메일로 로그인합니다. 카카오·네이버는 기기의 기본 브라우저에서 로그인한 뒤 `selfmarketing.ai.kr/auth/callback/`이 `marketingark://login`으로 앱에 돌려주며(PKCE), 처음 온 회원은 앱에서 약관에 동의합니다. 이메일 신규 가입은 웹에서 합니다.
- 로그인은 유지됩니다. 비밀번호는 저장하지 않고 갱신 토큰만 Android Keystore 키로 암호화합니다. 로그인이 만료돼도 쓰던 신청서는 남습니다.
- 받은 결과물(산출물) 읽기·복사, 파일 첨부 주문, 앱 안 회원 탈퇴 신청을 지원합니다.
- 약관·개인정보처리방침·탈퇴 안내는 사이트 메뉴가 없는 `/app/terms/`, `/app/privacy/`, `/app/account-deletion/`을 엽니다. Google Play는 다른 결제로 이어지는 페이지를 앱에 연결하지 못하게 하므로 메뉴가 있는 원래 주소로 바꾸지 마세요. 상품 안내의 충전·부가세 문장도 같은 이유로 `scripts/catalog.cts`가 뺍니다.
- 홈페이지에서 직접 설치한 앱은 시작할 때 `/app/version.json`(`src/lib/arkInstall.ts`)을 읽어 더 새로운 설치 파일이 있으면 홈 화면에 알립니다. Google Play로 설치한 앱에는 띄우지 않습니다. 1.0.1에는 이 기능이 없습니다.
- 손익 계산과 월별 채널 기록, 오늘 할 일, 칼럼 검색 및 저장은 기기에서 동작합니다. 앱 자체 광고·추적 SDK는 넣지 않았습니다.

## 재현

JDK 21 및 Android SDK 36 환경에서 android 폴더의 Gradle Wrapper를 사용합니다. Windows에서는 gradlew.bat을 실행합니다.

```sh
./gradlew testDebugUnitTest lintRelease assembleDebug assembleRelease bundleRelease
./gradlew connectedDebugAndroidTest
```

공개 설정 없이 빌드하면 로그인과 주문 전송이 비활성화됩니다. 마케팅방주 저장소의 Marketing Ark Android 수동 작업은 웹과 같은 NEXT_PUBLIC_SUPABASE_URL 및 NEXT_PUBLIC_SUPABASE_ANON_KEY 공개 설정을 빌드에 전달합니다. 관리자·서비스 역할 키를 클라이언트에 넣지 마세요. ARK_PRODUCTION=true이면 설정이 빠진 빌드를 중단합니다. 현재 수동 작업은 ARK_PLAY_READY=false입니다.

저장소 루트에서 웹 의존성 설치 후 다음 명령으로 공개 자료를 갱신합니다. 상품 옵션 또는 요금이 바뀌면 실제 서버 단가와 대조하세요.

```sh
npx tsx android/scripts/catalog.cts
node android/scripts/content.cjs
cd supabase/functions/play-credit
deno check --no-config index.ts
deno test --no-config policy_test.ts settlement_test.ts
```

## 릴리스 서명과 복구

Windows의 scripts/sign-local.ps1은 Android SDK와 JDK가 준비된 환경에서 CI 압축 해제 경로를 InputFolder로, 비어 있는 경로를 OutputFolder로 받습니다. 서명용 저장소는 현재 사용자 프로필의 %LOCALAPPDATA%\\MarketingArk\\upload에 보관합니다. 암호 보호는 Windows DPAPI를 사용하며 현재 사용자와 PC에 묶입니다. 저장소와 보호 파일을 소스나 공유 압축에 넣지 마세요. 첫 Play 업로드 전 조직의 암호화 보관함에 복구 가능한 별도 백업을 확보하세요. 다른 PC에서 이 스크립트를 새로 실행하면 다른 서명이 생성됩니다.

Google Play의 앱 서명키와 개발자 업로드 키는 용도가 다릅니다. [Play 앱 서명 안내](https://developer.android.com/studio/publish/app-signing?hl=ko)를 참조하세요. 배포 이후 문제 발생 시 내부 테스트 출시 중단, 충전 상품 비활성화, 미처리 주문·영수증 대사, 수정 버전 테스트 및 더 높은 versionCode로 재발행 순서로 대응합니다. 이전 결제 내역을 삭제하거나 동일 영수증을 임의 적립하지 마세요.

## 검증 범위

- `testDebugUnitTest`는 계산·날짜·신청서 규칙을 시험합니다. `connectedDebugAndroidTest`는 기기 안에 띄운 가짜 회원 서버(`FakeStore`)로 로그인 유지·만료·카카오 첫 가입·파일 첨부 주문·탈퇴 신청을 시험하고 화면을 눌러 봅니다. CI가 Android 8(API 26)과 16(API 36)에서 함께 돌립니다. 화면 그림은 기기의 앱 폴더 `files/screens`에 남습니다.
- 실제 휴대폰에서의 카카오·네이버 로그인 왕복은 아직 시험하지 않았습니다. 새 버전 서명 뒤 실기기에서 먼저 확인하세요.
- 영수증 정책 13건과 모의 원장 재시도 등 5건, Deno 타입 검사 통과(1.0.1 기준, 이후 변경 없음). Google 실제 결제, 실회원 로그인을 통한 주문, 운영 DB 적립, 환불 처리는 시험하지 않았습니다.
- 릴리스용 Android Lint 오류 0건이어야 CI가 통과합니다. 1.0.1의 APK v2·v3, JAR 서명 및 bundletool 1.18.3 검증 통과. 업로드 인증서는 로컬 자체 서명입니다.
- Play 등록과 서비스 연동 순서는 store/launch.md를 참고하세요.
