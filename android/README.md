# 마케팅방주 Android

2026년 12월 24일 기준 내부 테스트 후보 1.0.0(1)입니다. Google Play에 공개되지 않았습니다. Android 8.0부터 지원하고 Android 16(API 36)을 대상으로 빌드합니다. 패키지명은 kr.ai.selfmarketing.ark입니다. Play에서 이 이름의 등록 가능 여부는 아직 확인되지 않았습니다.

## 설치 및 확인

- MarketingArk-test.apk는 Android 기기 직접 설치용입니다. Google Play 상품 등록 전이라 신규 충전은 비활성화했습니다. 운영 회원 서비스에 연결되며, 보유 캐시로 주문을 확정하면 실제 주문이 접수되고 캐시가 차감될 수 있습니다. 둘러볼 때는 최종 주문 확정을 누르지 마세요.
- MarketingArk-internal.aab는 조직 계정 생성 후 내부 테스트에 사용할 후보입니다. Play 앱 서명은 아직 등록 전입니다. Play 발급 서명과 직접 설치 서명이 달라지면 기존 설치본 삭제가 필요합니다. 삭제 전에 기기 내 기록을 보존하세요.
- 홈페이지·로고·원고 등 고정 요금 9종에만 신청서를 구현했습니다. 필수 파일·비밀번호·추가 요금·조건부 문항이 있는 상품, 리뷰 및 트래픽 관련 상품은 제외했습니다. 상품 9종과 칼럼 24편은 빌드 시점 자료입니다.
- 기존 회원의 이메일 로그인을 지원합니다. 신규 가입·소셜 로그인은 포함되지 않습니다. 잔액과 최근 주문 최대 100건은 서버에서 조회합니다. 로그인 세션은 메모리에만 유지됩니다.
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

- Android 단위 테스트 5개, 전용 Android 15 가상 기기의 이용 흐름·9종 신청서 검증, 서명한 설치본 별도 실행 검증을 통과했습니다.
- 영수증 정책 13건과 모의 원장 재시도 등 5건, Deno 타입 검사 통과. Google 실제 결제, 실회원 로그인을 통한 주문, 운영 DB 적립, 환불 처리는 시험하지 않았습니다.
- 릴리스용 Android Lint 오류 0건. 버전 안내, Compose 인자 순서, 단색 아이콘, KTX 권장 사항 등 경고 11건이 남았습니다. APK v2·v3, JAR 서명 및 bundletool 1.18.3 검증 통과. 업로드 인증서는 로컬 자체 서명입니다.
- Play 등록과 서비스 연동 순서는 store/launch.md를 참고하세요.