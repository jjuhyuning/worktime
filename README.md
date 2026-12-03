# worktime — 유연근무 출퇴근 기록

개인용 출퇴근 기록 · 근무시간 계산 웹앱. 폰과 PC에서 같은 데이터를 보도록 Supabase에 저장합니다.
(Supabase를 설정하지 않으면 브라우저 localStorage에만 저장되는 로컬 모드로 동작합니다.)

## 기능
- 월 이동(◀ ▶), 처음 열면 이번 달 (한국시간 기준)
- 월 요약: 월 기준 / 오늘까지 기준 / 오늘까지 근무 / 차이 / 남은 시간 / 남은 근무일 / 하루 평균 필요 / 예상 합계
- 일별 표: 근무유형, 계획 출퇴근 → 계획 근무 자동 계산, **계획대로** 버튼, 실제 출퇴근 → 실근무, 체크(경고)
- 날짜를 누르면 휴게·코어타임·인정시간·메모
- 기본 출퇴근 시간 **빈 계획 일괄 입력** (계획이 빈 '정상' 근무일만)
- 공휴일 관리(☰ 메뉴): 기본 한국 공휴일 + 추가/수정/삭제/복원
- JSON 내보내기/가져오기(백업)

## 계산 규칙
`src/lib/rules.ts`, `src/lib/month.ts` (UI와 분리된 순수 함수), 테스트는 `src/lib/rules.test.ts`.

- 인정 시간대: 정상 06:00~22:00 / 오전반차 13:00~22:00 / 오후반차 08:00~12:00
- 휴게 = 후보 [점심겹침, max(점심,30), max(점심,60), max(점심,90)] 중 (체류−후보)에 필요한 휴게 ≤ 후보인 첫 값
- 필수 휴게: 4h 초과 30분, 8h 이상 60분, 12h 이상 90분, 정확히 4h는 2026-12-09까지 30분 / 12-10부터 0분
- 근무는 최대 12h, 반차 인정 = 실근무 + 4h, 연차 = 8h
- 오늘까지 기준·근무는 오늘을 포함
- 남은 시간 = 월 기준 − (실제 인정 + 앞으로 잡힌 연차·반차 인정분), 남은 근무일 = 오늘 이후(포함) 정상·반차일 중 실제 퇴근이 없는 날

## 처음 설정 (한 번만)

### 1. Supabase
1. https://supabase.com 가입 → **New project**
2. **SQL Editor** → `supabase/schema.sql` 내용 붙여넣고 **Run**
3. **Authentication → Sign In / Providers → Email**: 혼자 쓸 거면 *Confirm email* 을 꺼 두면 가입 즉시 로그인됩니다.
   (켜 두면 가입 확인 메일의 링크를 눌러야 하며, 이때 **Authentication → URL Configuration → Site URL** 을 아래 Pages 주소로 바꿔 두세요.)
4. 가입을 마친 뒤 다른 사람이 가입하지 못하게 **Allow new users to sign up** 을 끄면 좋습니다.
5. **Project Settings → API** 에서 `Project URL` 과 `anon public` 키 복사

### 2. GitHub
1. 저장소 **Settings → Secrets and variables → Actions → Variables** 탭에서 변수 2개 추가
   - `VITE_SUPABASE_URL` = Project URL
   - `VITE_SUPABASE_ANON_KEY` = anon public 키 (공개되어도 되는 키이며, 데이터는 RLS로 본인만 접근)
2. **Settings → Pages → Build and deployment → Source** 를 **GitHub Actions** 로
3. **Actions** 탭에서 *Test & Deploy* 를 다시 실행(Re-run) → `https://jjuhyuning.github.io/worktime/` 에서 열림
4. 폰에서는 브라우저 메뉴의 "홈 화면에 추가"로 앱처럼 쓸 수 있습니다.

## 개발
```bash
npm install
cp .env.example .env.local   # Supabase 값 입력 (없으면 로컬 모드)
npm run dev
npm test
```
