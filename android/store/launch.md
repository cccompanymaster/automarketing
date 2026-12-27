# 마케팅방주 Google Play 등록 순서

## 1. 운영자 확인

1. [Google 개발자용 국가별 안내](https://www.dnb.com/en-us/smb/duns/google-developers.html)의 ASIA PACIFIC에서 대한민국을 누르면 [나이스디앤비 Q&A](https://global.nicednb.com/csQna.do)로 연결됩니다. 회사명과 실제 문의 담당자 이름·전화번호·이메일을 입력합니다. 등록을 누르면 외부로 전송됩니다. 문의 초안은 아래에 있습니다.

> 안녕하세요. Google Play Console 조직 개발자 계정 등록을 위해 사업장에 기존 D-U-N-S 번호가 부여되어 있는지 확인하고 싶습니다. 미발급 상태라면 Google 개발자용 무료 신규 발급 절차, 필요 서류와 안전한 제출 방법을 안내해 주세요. 유료 신용평가나 급행 서비스는 신청하지 않습니다. 감사합니다.

2. [Google 등록 요건](https://support.google.com/googleplay/android-developer/answer/13628312?hl=ko)에 따라 D-U-N-S 9자리와 사업자 서류의 상호·주소를 대조합니다. D&B 무료 절차에 시간이 소요될 수 있습니다. 미국 사업자용 ZIP 검색에 한국 우편번호를 넣지 마세요.
3. [Google Play Console](https://play.google.com/console/)에서 회사 또는 비즈니스를 선택합니다. 등록 권한을 가진 담당자가 공식 조직 정보, 담당자 연락처, 공개 개발자 연락처를 확인하고 회사 인증과 약관 검토, [1회 등록비 미화 25달러](https://support.google.com/googleplay/android-developer/answer/6112435?hl=ko)를 직접 처리합니다. 인증·결제 자료를 채팅으로 전달할 필요가 없습니다.

## 2. 계정 개설 뒤 Console 작업

- 앱 이름 마케팅방주, 기본 언어 한국어, 카테고리 비즈니스, 무료 설치와 인앱 상품 형태로 준비했습니다. 사업자 연락처와 개발자 공개 이름은 최종 확인합니다.
- 업로드 키 백업 후 Play 앱 서명에 등록하고 내부 테스트에 AAB를 올립니다. listing-ko.txt의 설명, icon-512.png, feature-1024x500.png, screenshots 폴더의 사진을 사용합니다. 사진 속 잔액·주문·성과 숫자는 예시이며 실제 회원 정보가 아닙니다.
- 앱 액세스 설문에는 실고객 정보가 없는 심사용 계정으로 로그인과 주문 확인 방법을 제공합니다. 접근 권한과 계정은 Play Console의 전용 입력란에서 관리합니다. 타깃 연령·콘텐츠 등급·광고·금융 기능·데이터 보안 등은 출시 시점의 실제 동작을 기준으로 작성합니다.
- 개인정보처리방침 7번(안드로이드 앱)과 회원 탈퇴 신청 페이지(https://selfmarketing.ai.kr/account-deletion/)는 게시돼 있습니다. 설문은 privacy-review.md의 답안을 사용합니다.
- 새 버전을 직접 설치용으로도 배포하면 홈페이지 src/lib/arkInstall.ts의 code(versionCode)·버전·파일·SHA-256과 /app/ 페이지의 로그인 안내 문구(지금은 이메일만 가능한 1.0.1 기준)를 함께 바꿉니다.
- 탈퇴 신청은 관리자 → 문의에 '회원 탈퇴 신청'으로 들어옵니다. **Supabase에서 회원 계정을 바로 삭제하지 마세요.** 5년 보관해야 하는 충전·주문 기록까지 함께 지워집니다.

## 3. 충전과 신청

- play-products.csv는 **수동 대조표**입니다. Play 상품은 대한민국 일회성 소모성으로 준비합니다. 다중 수량·프로모션·구독은 사용하지 않습니다. 앱은 Play의 원화 표시액이 대조표와 일치하는 옵션만 허용합니다. 예를 들어 149,000캐시는 부가세 포함 163,900원입니다. Play 수수료 및 세금 정산 조건, 상품 가격 허용 범위와 기존 웹 캐시의 교차 사용 정책을 출시 전에 확인합니다.
- [Google 결제 정책](https://support.google.com/googleplay/android-developer/answer/9858738?hl=ko)을 적용해 앱 안에서는 Google Play Billing을 사용합니다. 앱에서 외부 충전 페이지를 호출하지 않습니다. [일회성 구매 검증](https://developers.google.com/android-publisher/api-ref/rest/v3/purchases.productsv2/getproductpurchasev2)에 필요한 Android Publisher API 접근 권한을 해당 앱에만 부여합니다.
- 기존 웹과 동일한 place_order 5개 인자 버전, 원장 credit_payment의 사용자 검증과 payment_id 고유 제약, payment_events 조회 권한, 서버 단가 재검증을 테스트 DB에서 확인합니다. 기존 schema.sql의 오래된 4개 인자 예시를 운영 DB에 덮어쓰지 마세요.
- Supabase의 play-credit 함수를 별도 검증 프로젝트에 먼저 배포합니다. PLAY_SERVICE_ACCOUNT_JSON은 서버 비밀 저장소에만 저장합니다. PLAY_CREDIT_MODE=isolated-test 및 PLAY_ISOLATED_TEST_URL을 검증 프로젝트 주소로 설정합니다. 검증 서버 전용 빌드에서 ARK_PLAY_READY=true로 컴파일하고 versionCode를 올립니다. 운영 회원과 테스트 결제의 잔액을 혼용하지 않습니다.
- 라이선스 테스터 경로로 승인·취소·대기, 타 계정 거절, 통신 장애 후 복원, 반복 전송 1회 적립, 잔액 부족, 18개 신청서 및 웹 주문 상태 반영을 확인합니다. 스토어 주문 취소·환불 후 원장 정정, 미소비 구매 재처리 절차를 마련하고 검증합니다. 현재 코드는 결제 후 발생하는 환불을 자동으로 회수하지 않습니다.
- 검증 후 서버를 운영으로 분리해 PLAY_CREDIT_MODE=live를 설정하고 다음 빌드에만 결제를 활성화합니다. 등록 전 빌드의 결제 버튼은 잠겨 있습니다. 결제 승인이나 주문 전송은 지금까지 수행하지 않았습니다. 실제 배포 전 사용 가능 상품과 요금을 다시 확인합니다.
- 테스트 통과 후 스토어 설명에 충전 경로와 세금 포함 최종 결제액 안내를 추가하고 검토용 앱을 제출합니다. Google의 검토 결과에 따라 공개 일정을 확정합니다.
