# 카카오 · 네이버 · 구글 로그인 연결

코드와 서버 준비는 끝났습니다. 아래는 **사장님이 콘솔에서 하실 일**입니다.
각 로그인은 마지막에 GitHub 변수를 `true`로 바꿔야 버튼이 나타납니다.
(켜기 전에는 버튼이 숨겨져 있어서 방문자가 오류 화면을 볼 일이 없습니다.)

## 구조 (참고)

| | 카카오 | 네이버 |
|---|---|---|
| Supabase 지원 | 기본 지원 | 미지원 → **Custom OAuth 공급자**로 추가 |
| 추가 서버 | 없음 | `naver-userinfo` Edge Function (배포 완료) |
| 로그인 후 돌아오는 곳 | `/auth/callback/` | `/auth/callback/` |
| 켜는 스위치 | `NEXT_PUBLIC_KAKAO_LOGIN_ENABLED` | `NEXT_PUBLIC_NAVER_LOGIN_ENABLED` |

네이버는 회원정보를 `response` 안에 한 번 더 감싸서 보내서 Supabase가 이메일을
못 읽습니다. `naver-userinfo` 함수가 중간에서 표준 형식(sub, email)으로 풀어줍니다.
비밀키는 없고, 로그인한 본인의 네이버 토큰으로 본인 정보만 조회합니다.

**동의 기록**: 소셜 가입은 약관 체크 후 버튼을 누르면 그 선택이 그대로 기록되고,
체크 없이 누르거나 로그인 화면에서 처음 들어온 경우엔 로그인 직후 **약관 동의
화면**이 뜹니다. 이메일 인증 대기로 기록이 빠졌던 기존 가입자도 다음 로그인 때
자동으로 기록됩니다.


## 사장님 전용 테스트 모드 (고객에게는 안 보임)

`https://selfmarketing.ai.kr/start?social_preview=on` 으로 한 번 열면 **그 브라우저에서만**
카카오·네이버 버튼이 보입니다(변수를 켜지 않아도 됨). 끄려면 `?social_preview=off`.
→ 네이버 검수 전(테스터만 로그인 가능)에도 실제 사이트에서 테스트하고, 검수용 캡처를
실제 화면으로 찍을 수 있습니다. 고객에게 공개할 때만 GitHub 변수를 `true`로 켜세요.

---

## A. 카카오 (약 20분)

### 1) 카카오 앱 만들기
https://developers.kakao.com → 로그인 → **내 애플리케이션 → 애플리케이션 추가하기**
- 앱 이름: `마케팅방주` / 회사명: `노아데이터베이스` / 카테고리: 비즈니스 → 저장

### 2) 키 2개 복사 + 리다이렉트 URI 등록
**앱 설정 → 앱 → 플랫폼 키 → REST API 키** 클릭
- **REST API 키** 복사 → Supabase의 *Client ID*
- **카카오 로그인 리다이렉트 URI** 에 아래 입력 → 저장
  ```
  https://weytdwzwviamqrtzrjmg.supabase.co/auth/v1/callback
  ```
- 같은 화면의 **카카오 로그인 Client Secret** 코드 복사 → Supabase의 *Client Secret*,
  그리고 **활성화** 상태로

### 3) 카카오 로그인 켜기 + 이메일 받기
- **제품 설정 → 카카오 로그인 → 일반 → 사용 설정: ON**
- **이메일을 받으려면 비즈 앱 전환이 필요합니다**: 앱 설정 → 앱 → 일반 →
  **비즈니스 정보**에 사업자등록번호(`224-73-00560`) 입력
- **제품 설정 → 카카오 로그인 → 동의항목**
  - 로그인 요청 범위는 닉네임과 카카오계정 이메일입니다. 전화번호·성별·연령대·프로필 사진을 추가로 요청하지 않습니다.
  - **카카오계정(이메일): 필수 동의**

> 이메일이 꼭 필요한 이유: 관리자 페이지에서 원고 같은 산출물을 **회원 이메일로
> 찾아서** 올립니다. 이메일 없는 카카오 회원에게는 산출물을 보낼 수 없습니다.

### 4) Supabase에 입력
https://supabase.com/dashboard/project/weytdwzwviamqrtzrjmg/auth/providers
→ **Kakao** 펼치기 → **Enable** 켜기 → Client ID / Client Secret 붙여넣기 → **Save**

### 5) 버튼 켜기
https://github.com/cccompanymaster/automarketing/settings/variables/actions
→ `NEXT_PUBLIC_KAKAO_LOGIN_ENABLED` = `true` →
https://github.com/cccompanymaster/automarketing/actions/workflows/deploy.yml → **Run workflow**

---

## B. 네이버 (약 30분 + 검수 대기)

### 1) Supabase 콜백 주소 먼저 복사 (아직 저장하지 않음)
https://supabase.com/dashboard/project/weytdwzwviamqrtzrjmg/auth/providers
→ **Custom OAuth Providers → New Provider → Manual configuration**
→ 화면에 표시되는 **Callback URL** 을 복사해 두세요. (창은 열어둔 채로)

### 2) 네이버 앱 등록
https://developers.naver.com/apps/#/register
- 애플리케이션 이름: `마케팅방주`
- 사용 API: **네이버 로그인**
- 제공 정보 선택: 회원이름·이메일·휴대전화번호·출생연도·연령대(필수), 생일·성별(추가)
  - 7개 모두 마이페이지 **내 정보** 카드에 표시·수정됩니다. 검수의 "제공정보 활용처"는
    이 화면 캡처로 제출합니다. 여기서 항목을 더 늘리면 그 항목도 화면에 써야 합니다.
- 로고 이미지: `마케팅방주_네이버로고_140.png` / 애플리케이션 이름: `마케팅방주`
  (네이버를 연상시키는 이름·로고는 반려)
- 로그인 오픈 API 서비스 환경: **PC 웹**
  - 서비스 URL: `https://selfmarketing.ai.kr`
  - Callback URL: 1)에서 복사한 주소
- 등록 → **Client ID / Client Secret** 복사

### 3) Supabase에 네이버 공급자 추가 (1)의 창으로 돌아가서)
| 칸 | 값 |
|---|---|
| Identifier | `custom:naver` ← **정확히 이대로** (코드가 이 이름을 씁니다) |
| Name | `네이버` |
| Client ID / Client Secret | 2)에서 복사한 값 |
| Authorization URL | `https://nid.naver.com/oauth2.0/authorize` |
| Token URL | `https://nid.naver.com/oauth2.0/token` |
| UserInfo URL | `https://weytdwzwviamqrtzrjmg.supabase.co/functions/v1/naver-userinfo` |
| Scopes | 비워두기 (필수 입력이면 `profile`) |
| Custom claims allowlist (있으면) | `age_range, birthyear, birthday` ← 내 정보의 연령대·생일 자동 입력용 |

→ **Create and enable provider**

### 4) 테스트 후 버튼 켜기
- `NEXT_PUBLIC_NAVER_LOGIN_ENABLED` = `true` 등록 → Run workflow
- 사장님 네이버 계정으로 로그인 테스트

> ⚠️ **네이버 검수**: 등록 직후 네이버 앱은 **"개발 중"** 상태라 **앱 관리자와 등록한
> 테스터만** 로그인됩니다. 일반 방문자에게 열려면 네이버 개발자센터에서
> **검수 요청**(서비스 설명·화면 캡처 제출, 보통 며칠 소요)을 통과해야 합니다.
> 검수 전에 버튼을 켜두면 일반 방문자는 네이버 화면에서 막히니, **테스트가 끝나면
> 변수를 다시 비워두고 검수 통과 후 켜는 것**을 권합니다.

### 5) 네이버 검수 신청 (정식 오픈용)
네이버 개발자센터 → 내 애플리케이션 → **네이버 로그인 검수 상태** 탭. 결과는 2~3 영업일 뒤 이메일로 옵니다.

준비물(사장님 네이버 아이디로 실제 로그인하면서 캡처):
1. **로그인 버튼이 보이는 화면**: `/start` → 가입 화면 (네이버 버튼 포함)
2. **로그인 과정 전체를 단계별로**: 네이버 버튼 클릭 → 네이버 동의 화면 →
   (처음이면) "마지막 단계예요" 약관 동의 화면 → 마이페이지 도착
   → 캡처를 파일 하나로 묶어 첨부 (PDF 또는 이미지 여러 장을 한 장으로)
   → "별도 비밀번호 입력 없이 약관 동의만으로 가입 완료"라고 적어두세요
3. **제공정보 활용처**: 마이페이지 **내 정보** 카드(7개 항목) 캡처
4. **업종 선택**: 해당 없으면 "없음"

검수에서 확인하는 것 (네이버 공식 가이드 기준, 우리 상태):
| 항목 | 상태 |
|---|---|
| 가입 시 별도 비밀번호 요구 금지 (특약 ⑧, 위반 시 반려) | ✅ 요구 안 함 |
| 버튼 디자인 가이드 준수 (#03A94D, 공식 N 로고, 글자 < 로고) | ✅ 적용 |
| 가입·로그인 화면 모두에 버튼 | ✅ 둘 다 있음 |
| 선택한 정보마다 활용처 | ✅ 7개 모두 마이페이지 내 정보에 표시 (통계용 수집은 불인정) |
| 로고·앱 이름 | ✅ 마케팅방주 로고 |
| **서비스 콘텐츠 (업종)** | ⚠️ 아래 참고 |

> ⚠️ **업종 리스크**: 네이버는 "네이버 등 포털의 정상적인 운영을 저해하는 어뷰징
> 우려가 있는 서비스"에 소명을 요구하거나 반려할 수 있다고 명시합니다(검수 가이드 FAQ 4.4).
> 플레이스 트래픽·리워드, 블로그 이웃관리, 카페 홍보처럼 **네이버 노출에 직접 작용하는
> 상품**이 있어서 반려되거나 소명 요청을 받을 가능성이 있습니다. 반려되면 카카오 로그인만
> 운영해도 됩니다(버튼은 변수로 따로 켜고 끕니다).

> ⚠️ **개인정보 제3자 제공 금지**: 네이버 로그인 약관(특약 1.2③, 7.3③)은 네이버 로그인으로
> 받은 정보(이메일 등)를 제3자에게 넘기는 것을 금지합니다. 회원이 제3자 제공에 동의했더라도
> **네이버로 가입한 회원의 정보는 DB 제공 대상에서 빼야 합니다.** 관리자 회원 목록에
> "제3자 제공 불가" 표시가 붙습니다. (약관·동의서 문구도 이에 맞게 수정해 둠)

### 문제가 생기면
- 네이버 로그인 후 오류가 나면: Supabase의 네이버 공급자 → Update → **PKCE 끄기**
  (네이버는 PKCE를 공식 지원하지 않습니다. 기본값으로 먼저 시도하세요)
- 이메일이 `@naver.com`이 아닌 회원은 첫 로그인 때 Supabase 확인 메일을 한 번 받습니다.
  네이버 소유가 확실하지 않은 이메일을 그대로 믿으면, 같은 이메일의 다른 계정과
  잘못 합쳐질 수 있어서 일부러 한 번 더 확인합니다.

---

## C. 구글 (약 15분)

코드는 준비돼 있고, 아래 설정을 마친 뒤 변수를 켜면 버튼이 나타납니다.

### 1) Google Cloud에서 OAuth 클라이언트 만들기
https://console.cloud.google.com → 프로젝트 선택(없으면 새로 만들기)
- **OAuth 동의 화면**: 사용자 유형 **외부**, 앱 이름 `마케팅방주`, 지원 이메일,
  승인된 도메인 `selfmarketing.ai.kr`, 개인정보처리방침 `https://selfmarketing.ai.kr/privacy/`
- 범위는 기본(이메일·프로필·openid)만 사용합니다. 다른 범위는 추가하지 않습니다.
- **사용자 인증 정보 → OAuth 클라이언트 ID 만들기 → 웹 애플리케이션**
  - 승인된 JavaScript 원본: `https://selfmarketing.ai.kr`
  - 승인된 리디렉션 URI:
    ```
    https://weytdwzwviamqrtzrjmg.supabase.co/auth/v1/callback
    ```
- 동의 화면을 **프로덕션으로 게시**합니다(테스트 상태면 등록한 테스터만 로그인됩니다).

### 2) Supabase에 입력
https://supabase.com/dashboard/project/weytdwzwviamqrtzrjmg/auth/providers
→ **Google** → **Enable** → Client ID / Client Secret 붙여넣기 → **Save**

> 비밀 값(Client Secret)은 Supabase 화면에만 넣고, 채팅·저장소·메일에는 남기지 않습니다.

### 3) 테스트 후 버튼 켜기
- `https://selfmarketing.ai.kr/start?social_preview=on` 으로 사장님 브라우저에서 먼저 로그인 테스트
- https://github.com/cccompanymaster/automarketing/settings/variables/actions
  → `NEXT_PUBLIC_GOOGLE_LOGIN_ENABLED` = `true` → deploy.yml **Run workflow**

구글은 휴대전화번호를 주지 않으므로, 가입한 회원이 마이페이지 내 정보에서 직접 입력합니다.
