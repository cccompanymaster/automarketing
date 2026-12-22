# 마케팅방주 정적 복구

GitHub Pages의 공개 배포본만 사용한다. 정상 원본의 2xx·3xx·4xx 응답은 그대로 전달한다.
원본 서버가 응답하지 않거나 5xx인 경우에만 GET·HEAD에 정적 파일을 제공한다.
인증서 검증 요청은 원본으로 보내고, 통계 API는 기존 전용 Worker가 처리한다.
저장된 배포본은 GitHub Actions와 자동 동기화되지 않는다.

## 배포본 교체

1. 운영 브랜치의 Deploy to GitHub Pages가 성공했는지 확인한다. Actions 실행 결과에서
   github-pages ZIP을 내려받고 실행 번호와 SHA-256을 확인한다. 로컬 개발 빌드는 사용하지 않는다.
2. `stage.py`의 RELEASES에 검증된 실행 번호와 해시를 추가한다. `wrangler.toml`의
   PAGES_RUN과 assets.directory를 같은 실행 번호로 맞춘다.
3. 이 폴더에서 Python 3.11 이상으로 `python -B stage.py "ZIP 파일 경로"`를 실행한다.
   검증된 사본은 Git이 무시하는 .wrangler 디렉터리에만 남긴다.
4. `node --test recovery.test.mjs` 통과 후 `npx --offline wrangler deploy --config wrangler.toml`로
   배포한다. 원본 장애 시 X-Static-Fallback 값과 실행 번호가 일치하는지 확인한다.
5. 홈, 상품, 피드, 사이트맵 전체, 없는 주소의 404, www 리디렉션, 비로그인 통계 API 401을 확인한다.
   원본 복구 시 X-Static-Fallback 헤더가 사라지고 신규 글이 반영되는지 확인한다.

## 되돌리기

복구본 오류 시 Cloudflare에서 ark-static-recovery의 직전 정상 버전으로 되돌린다.
원본 인증서가 만료된 상태에서 라우트를 먼저 해제하면 526 오류가 다시 노출된다.
인증서 재발급이 확인되면 검증 전용 임시 규칙을 비활성화하고 원본 인증서와 HTTPS를 다시 확인한다.
도메인 전체에 적용하는 Full (strict) 설정을 유지한다.
