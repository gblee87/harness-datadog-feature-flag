# Datadog Feature Flag Harness

Datadog Feature Flag + RUM 통합 데모 애플리케이션을 **3중 에이전트 하네스**로 자동 생성하고 검증하는 시스템입니다.

[Anthropic Engineering - Harness Design for Long-Running Apps](https://www.anthropic.com/engineering/harness-design-long-running-apps) 방법론을 기반으로 설계되었습니다.

---

## 하네스 구조

```
ff-by-harness/
├── agent.md                          # 전역 규칙 (에이전트 헌법)
│                                     #   - Tech Stack, 시나리오 정의, UI 스펙
│                                     #   - Datadog API 프로비저닝 흐름
│                                     #   - Quality Gates
│
├── harness_system/                   # 3중 에이전트 프롬프트
│   ├── 1_planner_prompt.md           #   Planner: 제품 사양 확장
│   ├── 2_generator_prompt.md         #   Generator: 코드 생성 (reference 참조)
│   ├── 3_evaluator_prompt.md         #   Evaluator: Playwright E2E 검증
│   └── orchestrator.py              #   Orchestrator: 에이전트 조율 엔진
│
├── skills/
│   ├── datadog_feature_flag_guide.md #   Datadog API 레퍼런스 + 코딩 가이드
│   └── reference/                    #   검증 완료된 코드 (17개 파일)
│       ├── FlagController.java       #     Backend: Datadog API 프록시
│       ├── App.tsx                   #     Frontend: 고정 사이드바 + 라우팅
│       ├── setup.sh                  #     Infra: 원커맨드 프로비저닝
│       └── ...
│
├── .husky/pre-commit                 # Quality Gate 자동 검증
└── workspace/                        # 생성된 애플리케이션 (삭제 후 재생성 가능)
    └── app/
```

## 생성되는 애플리케이션

### 개요

Datadog Feature Flag의 4가지 핵심 패턴을 하나의 앱에서 체험할 수 있는 인터랙티브 데모입니다.

| 시나리오 | Flag Key | 패턴 | 설명 |
|----------|----------|------|------|
| S1 | `feature-payment-v2` | Kill Switch | V2 결제 프로세서 장애 시 즉시 복구 |
| S2 | `new-ui-rollout-percent` | Progressive Rollout | 새 UI를 0%→10%→50%→100% 단계 배포 |
| S3 | `premium-feature` | User Targeting | VIP/Free 사용자별 기능 분기 |
| S4 | `enable-premium-banner` | A/B Test + RUM | 배너 variant별 CTR 비교 |

### 기술 스택

| Layer | Technology |
|-------|-----------|
| Frontend | React 18 + TypeScript + Vite + Tailwind CSS |
| Backend | Spring Boot 3.2 (Java 17) |
| Feature Flags | @datadog/openfeature-browser + Datadog API |
| Observability | Datadog RUM + APM (dd-java-agent) |
| Infra | Docker Compose (dd-agent + api-server + web-client) |

### 핵심 특징

- **Datadog 대시보드 접속 불필요** — 앱 내 버튼으로 모든 Flag 제어
- **원커맨드 프로비저닝** — `setup.sh` 실행만으로 RUM App + Feature Flag 4개 자동 생성
- **실시간 연동** — 버튼 클릭 → Datadog API → precompute → 3초 내 UI 반영
- **A/B 메트릭** — variant별 Impressions, Clicks, CTR 실시간 비교
- **클린업** — Home 페이지에서 원클릭으로 Datadog 리소스 삭제, setup.sh로 재생성

---

## 사전 요구사항

- **Docker Desktop** (Docker Compose 포함)
- **Node.js 20+** (Playwright E2E 테스트용)
- **Datadog 계정** — API Key + Application Key 필요

### Datadog Key 발급 방법

1. [Datadog](https://app.datadoghq.com) 로그인
2. **Organization Settings > API Keys** → API Key 복사
3. **Organization Settings > Application Keys** → Application Key 생성 후 복사

---

## 사용법 (Step by Step)

### Step 1: 프로젝트 다운로드

```bash
git clone <repository-url>
cd ff-by-harness
```

### Step 2: 환경 변수 설정

```bash
cd workspace/app
cp .env.example .env
```

`.env` 파일을 열어 **2개 값만** 입력합니다:

```env
DD_API_KEY=<발급받은 API Key>
DD_APP_KEY=<발급받은 Application Key>
DD_SITE=datadoghq.com
```

나머지 `VITE_DD_*` 값은 다음 단계에서 자동으로 채워집니다.

### Step 3: 프로비저닝 (원커맨드)

```bash
bash setup.sh
```

이 스크립트가 자동으로 수행하는 것:

| 단계 | 동작 |
|------|------|
| Step 1 | API Key 유효성 검증 |
| Step 2 | RUM Application "FF Harness Demo" 생성 (중복 시 재사용) |
| Step 3 | Feature Flag 4개 생성 (archived 시 unarchive) |
| Step 3b | 환경 queries 설정 (Development: demo, dev, local) |
| Step 3c | Flag 초기화 (모든 Boolean → DISABLED, Rollout → 0%) |
| Step 4 | `.env`에 `VITE_DD_APPLICATION_ID`, `VITE_DD_CLIENT_TOKEN` 자동 기록 |
| Step 5 | 검증 |

완료되면 다음과 같이 출력됩니다:

```
═══════════════════════════════════════════════
  Setup Complete
═══════════════════════════════════════════════
  RUM App Name:   FF Harness Demo
  Application ID: xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx
  Client Token:   pubxxxxxxxx...
  Feature Flags:  4개 등록
═══════════════════════════════════════════════
```

### Step 4: 앱 실행

```bash
docker compose up --build -d
```

3개 서비스가 시작됩니다:

| 서비스 | 포트 | 역할 |
|--------|------|------|
| web-client | **5180** | Frontend (React + nginx) |
| api-server | 8080 | Backend (Spring Boot + Datadog API 프록시) |
| dd-agent | 8126 | Datadog Agent (APM + Logs) |

### Step 5: 접속

브라우저에서 **http://localhost:5180** 접속

### Step 6: 시나리오 테스트

각 시나리오 페이지에서 **테스트 가이드** (접이식 패널)를 펼치면 단계별 안내가 있습니다.

#### S1: Kill Switch

1. "Feature Flag Enable" 버튼 클릭
2. 금액 1000 입력 → 결제 실행 → **V2 에러 발생**
3. "Kill Switch" (빨간 버튼) 클릭 → 즉시 Legacy로 전환
4. 같은 금액으로 재결제 → **성공**

#### S2: Progressive Rollout

1. "10%" 버튼 클릭 → 버킷 그리드에서 10개 셀 활성화
2. "50%" → "100%" 순서로 클릭 → 점진적 확대 확인
3. Sample User Buckets에서 동일 사용자 일관성 확인

#### S3: User Targeting

1. "Premium 활성화" 버튼 클릭
2. "user-vip (VIP)" 선택 → **Premium Dashboard** 표시
3. "user-001 (Free)" 선택 → **Standard Dashboard** + "Upgrade to VIP"
4. "Premium 비활성화" → VIP도 Standard

#### S4: A/B Banner + RUM Analytics

1. "Premium ON" 클릭 → Premium Banner 표시
2. 배너 3회 클릭 → RUM Metrics에서 clicks 증가
3. "Standard ON" 클릭 → Standard Banner
4. 배너 1회 클릭 → **CTR 비교** (Premium > Standard)

---

## Datadog 대시보드에서 확인

Flag 상태를 Datadog 대시보드에서 확인할 때:

1. **Software Delivery > Feature Flags** 이동
2. 좌측 상단 환경 드롭다운을 **"Development"**로 변경
3. 앱에서 제어한 Flag 상태가 반영되어 있음

> 이 데모는 `DD_ENV=demo` → **Development 환경**에서 동작합니다. Production 환경은 항상 DISABLED로 표시되며, 이는 정상입니다.

---

## 클린업 & 재시작

### 데모 환경 삭제

Home 페이지 하단 "데모 환경 삭제" 버튼 클릭 → Feature Flags 4개 archive + RUM App 삭제

### 재생성

```bash
bash setup.sh              # Flag unarchive + RUM App 재생성
docker compose up --build -d   # 새 credentials로 리빌드
```

### 완전 정지

```bash
docker compose down
```

---

## E2E 테스트

### 30회 반복 기본 테스트

```bash
npm install playwright
npx playwright install chromium
node e2e-verify.mjs
```

pageLoads, rumIntake, precompute, flagToggle, scenarioPages 5개 항목을 30회 반복 검증합니다.

### 전체 시나리오 검증 (Datadog API ↔ UI 일치)

```bash
node test-e2e-full.mjs
```

Sprint 0~5로 4개 시나리오 전체를 Datadog API 상태, precompute 응답, UI 표시가 일치하는지 검증합니다.

### 초기 상태 검증

```bash
node test-init-state.mjs
```

setup.sh 직후 모든 Flag가 올바른 초기 상태(DISABLED/0%)인지 검증합니다.

---

## 하네스로 앱 재생성

앱을 삭제하고 하네스만으로 처음부터 다시 생성할 수 있습니다:

```bash
# 1. 기존 앱 삭제
rm -rf workspace/app

# 2. Claude Code에서 하네스 기반 생성 요청
#    → agent.md, skills/, harness_system/ 참조하여 앱 생성
#    → skills/reference/ 파일을 먼저 복사 후 나머지 생성

# 3. 프로비저닝 + 실행
cd workspace/app
bash setup.sh
docker compose up --build -d
```

`skills/reference/`에 검증 완료된 핵심 코드 17개 파일이 있어, 재생성 시 동일한 품질의 앱이 만들어집니다.

---

## 주요 파일 설명

| 파일 | 역할 |
|------|------|
| `setup.sh` | Datadog 리소스 프로비저닝 (RUM App + Flag + 환경 + 초기화) |
| `docker-compose.yml` | 3-tier 서비스 정의 (dd-agent, api-server, web-client) |
| `FlagController.java` | Datadog Feature Flag API 프록시 (enable/disable/allocation) |
| `CleanupController.java` | 데모 환경 삭제 (Flag archive + RUM App delete) |
| `datadog.ts` | RUM SDK + OpenFeature 초기화 (IndexedDB 캐시 방지 포함) |
| `flag-api.ts` | Frontend → Backend Flag 제어 API + context 갱신 |
| `e2e-verify.mjs` | Playwright 30회 반복 E2E 테스트 |
| `test-e2e-full.mjs` | 5 Sprint 전체 시나리오 검증 (Datadog API ↔ UI) |

---

## 알려진 주의사항

| 항목 | 설명 |
|------|------|
| 브라우저 캐시 | OpenFeature SDK가 IndexedDB에 이전 값 캐시. 시크릿 창 또는 Ctrl+Shift+R로 해결 |
| Datadog 환경 | 앱은 Development 환경에서 동작. 대시보드에서 "Development"로 전환 필요 |
| Ad Blocker | 광고 차단기가 `datadoghq.com` 차단 가능. 시크릿 창(확장 비활성화)으로 해결 |
| Flag 생성 API | `Accept: application/json` 헤더 필수, `value_type` 대문자(`BOOLEAN`), `type` 하이픈(`feature-flags`) |
| Allocation 409 | allocation key에 UUID suffix 사용으로 충돌 방지 |
