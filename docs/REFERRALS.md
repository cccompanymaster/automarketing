# 마케팅방주 추천 적립 운영

앱과 웹은 같은 /app/ 주소를 공유한다. 추천 링크를 연 신규 회원은 앱 설치 전 이 페이지에서 먼저 가입한다. 앱은 기존 이메일 계정으로 로그인한다. 설치 파일 자체에 추천코드는 저장되지 않는다. 회원 가입 중에 입력하는 선택 항목이며, 초대 없이 가입해도 서비스 이용에는 차이가 없다.

## 적립 기준

- 추천코드는 회원별 10자리다. 마이페이지와 Android 1.0.1 이상 홈에서 공유한다. 이름, 이메일, 전화번호, 회원 ID를 공유 문구에 넣지 않는다.
- 추천인 코드 생성과 제도 시작 이후 생성된 신규 계정만 해당한다. 이메일 인증과 필수 가입 동의가 완료되면 가입자와 추천인에게 보너스 캐시를 1,000씩 지급한다. 기존 회원, 자기 추천, 재동의는 제외한다. 현재 중복 제한 단위는 계정이다. 한 사람이 여러 계정으로 가입하는 경우를 식별하려면 별도의 본인확인 정책이 필요하다.
- 먼저 접수된 주문 1건의 완료 상태에서 유상 캐시 사용액의 10%를 추천인에게 지급한다. 주문 금액에서 사용된 보너스 캐시를 빼고 10으로 나눈 후 1P 미만을 버린다. 예를 들어 149,000캐시에 보너스 1,000캐시를 쓰면 14,800P다. 보너스 기한은 기존 원장의 6개월 정책을 따른다.
- 첫 주문이 취소되거나 전액 보너스라면 다음 주문으로 넘기지 않는다. 완료 후 취소 시 남아 있는 해당 주문 보너스만 회수한다. 이미 사용하거나 만료된 부분은 review_cash에 남긴다. 고객의 유상 캐시를 임의로 차감하지 않는다.
- 혜택은 주문 완료 상태에 연결한다. 충전 자체, 외부 결제 승인, 관리자 보너스나 단순 클릭에는 지급하지 않는다. 주문 취소와 별개인 결제 취소는 기존 결제 검토 절차를 따른다.

## 배포 전 점검

1. 운영 백업과 대상 프로젝트, 기존 cash_transactions와 orders, consent_logs의 컬럼을 확인한다. member_operations.sql의 ark_cash_record와 ark_ops.bonus_spend가 작동해야 한다. 기존 설치 스크립트를 재실행하지 않는다. 운영 place_order가 주문과 원장 차감을 한 트랜잭션에 넣는지 확인한다. 완료 상태 수정은 관리자에게만 허용되어야 한다.
2. 저장소 루트에서 임시 폴더에 @electric-sql/pglite@0.6.4를 설치하고 scripts/test-referrals.mjs를 그 폴더로 복사한다. 작업 디렉터리는 저장소 루트로 유지하고 node로 복사본을 실행한다. 메모리 PostgreSQL에 기존 주문·동의·보너스 SQL을 조합해 검증한다. 운영 접속은 없다.
3. supabase/referrals.sql은 신규 마이그레이션이다. 단일 트랜잭션으로 1회 적용한다. 기본값은 꺼짐이다. 모의 검증 후 아래 구문으로 새 가입 적립을 시작할 수 있다.
4. 웹 빌드 변수 NEXT_PUBLIC_ARK_REFERRALS를 true로 두고 배포한다. 실제 고객 계정으로 시험 주문하지 않는다. 새 가입 화면, 회원의 마이페이지, 초대 링크의 자동 입력을 확인한다. 안드로이드는 재로그인 시 서버 설정을 다시 읽는다.

```sql
update ark_ops.referral_program
set enabled=true, live_from=coalesce(live_from, clock_timestamp())
where singleton and not enabled;
```

## 운영 확인과 중지

```sql
select enabled,live_from from ark_ops.referral_program;
select count(*) as joins,
  count(reward_tx) as paid_orders,
  count(*) filter (where review_cash>0) as refund_reviews,
  count(*) filter (where first_order is not null and debit is null) as unmatched_orders
from ark_ops.referrals;
```

신규 가입 적립을 중지하려면 아래 쿼리를 실행하고 웹 빌드 변수를 false로 되돌린다. 기존 가입자에게 약속한 첫 주문 보상과 취소 처리는 유지된다. 거래 원장과 적립 내역을 삭제하지 않는다.

```sql
update ark_ops.referral_program set enabled=false where singleton;
```

## 설치 링크 유지

공식 공유 주소는 https://selfmarketing.ai.kr/app/ 이다. 전체 공개 전까지 NEXT_PUBLIC_ARK_PLAY_LIVE를 켜지 않는다. Play 서명과 직접 설치본의 업데이트 호환성 및 일반 계정의 스토어 설치를 확인한 뒤 true로 전환하고 재배포한다. 직접 설치로 되돌리려면 해당 변수를 false로 재배포한다. 공개한 APK 주소는 해당 버전 파일로 유지한다.
