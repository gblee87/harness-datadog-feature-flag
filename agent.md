# Agent Constitution - Datadog Feature Flag Harness

## Project Identity

이 프로젝트는 **Datadog Feature Flag + RUM** 통합 데모 애플리케이션을 3중 에이전트 하네스로 생성하고 평가하는 시스템입니다.

## Global Rules

### 1. Tech Stack (고정)

| Layer | Technology | Version |
|-------|-----------|---------|
| Frontend | React + TypeScript + Vite | React 18.x, Vite 5.x |
| Styling | Tailwind CSS | 3.x |
| Feature Flags | `@datadog/browser-rum` + `@openfeature/web-sdk` + `@datadog/openfeature-browser` | latest |
| Backend | Spring Boot (Java 17) | 3.2.x |
| Observability | Datadog RUM + APM (`dd-trace-api`) | latest |
| Infra | Docker Compose (dd-agent + api-server + web-client) | - |

### 2. Feature Flag Scenarios (필수 구현 대상)

| ID | Scenario | Flag Key | Type | 검증 포인트 |
|----|----------|----------|------|-------------|
| S1 | Emergency Kill Switch | `feature-payment-v2` | Boolean | 장애 시 즉시 OFF -> 레거시 폴백 확인 |
| S2 | Progressive Rollout | `new-ui-rollout` | String + Number | 0% -> 10% -> 50% -> 100% 단계적 배포 |
| S3 | User Targeting | `premium-feature` | Boolean + Context | VIP/Free 사용자별 분기 |
| S4 | A/B Test Banner + RUM Analytics | `enable-premium-banner` | Boolean | variant별 CTR 비교 + RUM Event Log |

### 3. Coding Conventions

- **파일명**: kebab-case (`feature-boundary.tsx`)
- **컴포넌트명**: PascalCase (`FeatureBoundary`)
- **Flag 평가**: 반드시 `FeatureBoundary` 래퍼 컴포넌트 사용
- **Polling 주기**: 3-5초 (이벤트 기반 미지원 시)
- **Error Reporting**: `datadogRum.addError()` 사용
- **User Context**: `datadogRum.setUser()` 로 타겟팅 속성 바인딩
- **환경 변수**: `VITE_` prefix (frontend), `DD_` prefix (Datadog)
- **UI 언어**: 설명문(동작 방식), 테스트 가이드, 버튼 레이블은 **한글**로 작성

### 4. UI Design Specification (필수 준수)

#### Layout

- **고정 사이드바**: `fixed inset-y-0 left-0 z-10 w-64` + 흰색 배경 + `border-r border-gray-200`
- **스티키 헤더**: `sticky top-0 z-10 bg-white/80 backdrop-blur-sm h-16` (글래스모피즘)
- **메인 콘텐츠**: `ml-64 pt-16` (사이드바 + 헤더 오프셋)

#### Sidebar

```
┌─────────────────────────┐
│ 🔲 FF Demo              │  ← 로고 아이콘 (rounded-lg bg-primary-600) + 타이틀
│    Feature Flag Demo     │
├─────────────────────────┤
│ Scenarios                │  ← 섹션 레이블 (text-xs uppercase text-gray-400)
│  🏠 Home                 │  ← NavLink + SVG 아이콘 (h-5 w-5)
│  ⚡ Kill Switch          │
│  📊 Progressive Rollout  │
│  👥 User Targeting       │
│  🧪 A/B Banner           │
│                          │
│ Tools                    │
│  ⚙️  Admin               │
├─────────────────────────┤
│ demo / v1.0.0            │  ← 푸터: 환경 정보 (font-mono text-xs)
└─────────────────────────┘
```

- 각 NavLink에 **SVG 아이콘** 필수 (text-only 금지)
- 현재 경로: `bg-primary-50 text-primary-700 border-r-2 border-primary-600`
- 비활성: `text-gray-600 hover:bg-gray-50`

#### Color System

CSS에서 `primary` 컬러 변수를 사용한다. Tailwind의 `indigo`를 직접 사용하지 않는다.

```css
@layer base {
  :root {
    --color-primary-50: theme('colors.indigo.50');
    --color-primary-100: theme('colors.indigo.100');
    /* ... 50~900 전체 매핑 */
    --color-primary-600: theme('colors.indigo.600');
    --color-primary-700: theme('colors.indigo.700');
  }
}
```

`tailwind.config.js`에서 `colors.primary`를 CSS 변수로 확장한다.

#### Home Page

1. **Hero 섹션**: `bg-gradient-to-br from-primary-600 via-primary-700 to-purple-700` + 큰 아이콘 + 제목
2. **Setup Status**: 2×2 그리드, 각 항목에 StatusIcon(✅/⬜) + 레이블 + 상세 값 (모노스페이스)
3. **Architecture Diagram**: `<pre>` 안의 ASCII 아트
4. **Flag Configuration Table**: 시나리오별 색상 뱃지 (S1=red, S2=blue, S3=purple, S4=green) + 실시간 값
5. **Scenario Cards**: 2×2 그리드, 각 카드에 색상 아이콘 + 제목 + 설명 + flag key (모노) + 화살표
6. **클린업 섹션**: `border-red-200` + 빨간 제목

#### Scenario Cards 색상

| ID | 배경 | 아이콘 색 |
|----|------|----------|
| S1 | `bg-red-100` | `text-red-600` |
| S2 | `bg-blue-100` | `text-blue-600` |
| S3 | `bg-purple-100` | `text-purple-600` |
| S4 | `bg-green-100` | `text-green-600` |

#### 필수 CSS Components (index.css @layer components)

```
.card, .card-hover, .btn-primary, .btn-secondary, .btn-danger,
.badge-green, .badge-red, .badge-blue, .badge-purple, .badge-gray,
.explanation-panel, .page-title, .page-subtitle, .section-title,
.status-dot, .input-field, .nav-link, .nav-link-active,
.gradient-premium (purple-600→indigo-600), .gradient-standard (blue-500→gray-500)
```

### 5. Automated Datadog Provisioning (최우선 원칙)

사용자는 **DD_API_KEY와 DD_APP_KEY만 .env에 입력**한다. 나머지는 자동화한다.

#### 사용자 입력 (딱 2개)

```env
# .env - 사용자가 입력하는 유일한 값
DD_API_KEY=<Datadog Org API Key>
DD_APP_KEY=<Datadog Application Key>
DD_SITE=datadoghq.com          # optional, default
```

#### Setup Script가 자동으로 수행하는 것

`setup.sh` (또는 `npm run setup`) 실행 시:

1. **RUM Application 생성** - `POST /api/v2/rum/applications`
   - 응답에서 `application_id`, `client_token` 자동 추출
2. **Feature Flag 4개 생성** - `POST /api/v2/feature-flags`
   - S1: `feature-payment-v2` (BOOLEAN)
   - S2: `new-ui-rollout-percent` (INTEGER, variants: 0/10/50/100)
   - S3: `premium-feature` (BOOLEAN)
   - S4: `enable-premium-banner` (BOOLEAN)
   - 이미 존재하면 스킵 (중복 방지)
3. **.env 자동 완성** - 추출된 `VITE_DD_APPLICATION_ID`, `VITE_DD_CLIENT_TOKEN`을 .env에 기록
4. **검증** - 생성된 리소스가 정상인지 API로 확인

```
사용자 입력:  DD_API_KEY, DD_APP_KEY
     ↓
[setup.sh]
     ├── Step 1: API Key 검증
     ├── Step 2: POST /api/v2/rum/applications → application_id, client_token
     ├── Step 3: POST /api/v2/feature-flags × 4 (중복 시 스킵)
     ├── Step 3b: PUT /api/v2/feature-flags/environments/{id} (queries 설정: demo→Development)
     ├── Step 3c: Flag 초기화 (Boolean: disable만. Integer: enable+allocation(default=100%))
     │          ※ 모든 Flag는 **Development 환경**에만 적용됨 (dd_env=demo 매칭)
     │          ※ Datadog 대시보드에서는 환경을 "Development"로 전환해야 상태 확인 가능
     │          ※ Production 환경은 항상 DISABLED로 표시됨 (정상)
     ├── Step 4: .env에 VITE_DD_* 값 기록
     └── Step 5: 검증 완료 메시지
     ↓
자동 생성:  RUM App, Client Token, Feature Flags 4개, .env 완성
```

#### Datadog API 인증 헤더

모든 API 호출에 다음 헤더를 사용한다:
```
DD-API-KEY: ${DD_API_KEY}
DD-APPLICATION-KEY: ${DD_APP_KEY}
```

#### In-App Flag Control (Datadog 대시보드 이동 불필요)

사용자는 **Datadog 대시보드에 한 번도 접속하지 않고** 데모 앱 안에서 모든 시나리오를 테스트할 수 있어야 한다.

Backend가 Datadog Feature Flag API의 **프록시** 역할을 한다:
```
[데모 앱 버튼 클릭]
     → Frontend fetch('/api/v1/flags/:key', { method: 'PUT', body: { value } })
     → Backend (Spring Boot)
     → Datadog API (PUT /api/v2/feature-flags/{flag_id})
     → Flag 변경 반영
     → Frontend polling (3초) → UI 업데이트
```

필수 Backend API:
- `GET  /api/v1/flags`           — 전체 플래그 목록 + 현재 값 조회
- `PUT  /api/v1/flags/:key`      — 플래그 값 변경 (boolean toggle, number set)
- `POST /api/v1/flags/:key/reset` — 플래그를 기본값으로 초기화

필수 Frontend UI:
- 각 시나리오 페이지에 **플래그 제어 버튼**을 직접 배치 (Admin 이동 불필요)
- S1: "Feature Flag Enable" / "Kill Switch"(빨간색 긴급 버튼) 2개
- S2: "10% / 50% / 100%" 단계별 버튼
- S3: 별도 제어 불필요 (사용자 프리셋 선택이 곧 타겟팅)
- S4: "Premium 배너 ON" / "Standard 배너 ON" 버튼

#### 데모 환경 클린업 (Home 페이지)

Home 페이지 하단에 **클린업 버튼**을 배치한다:
- "데모 환경 삭제" 버튼 클릭 → `POST /api/v1/cleanup`
- Feature Flags 4개 archive + RUM Application 삭제
- `setup.sh` 재실행으로 재생성 가능
- 확인 dialog 필수 (실수 방지)
- **삭제 후 Setup Status가 실시간 반영**되어야 한다:
  - `GET /api/v1/flags/status` → `{ connected, flagCount, rumAppCount }`
  - 삭제 전: "Datadog Connected", flags 4개, RUM App 1개
  - 삭제 후: "Not Connected", "삭제됨" 표시
  - 3초 폴링으로 자동 갱신 (환경변수가 아닌 Backend 실시간 조회)

Backend `CleanupController`:
- Feature Flag: `POST /api/v2/feature-flags/{id}/archive`
- RUM App: `DELETE /api/v2/rum/applications/{id}`
- "FF Harness Demo" 이름의 리소스만 대상

`setup.sh`는 archived 플래그를 자동 unarchive:
- 플래그 조회 → `archived_at`이 not null이면 `POST .../unarchive`

#### Demo Page에 구성 정보 시각화

앱의 **데모 페이지(/demo 또는 Home)**에 다음을 표시한다:
- 현재 연결된 Datadog Org / RUM App 정보
- 등록된 4개 Feature Flag의 구성 상태 (key, type, 현재 값)
- 각 시나리오가 어떤 Flag를 사용하고, 어떤 흐름으로 동작하는지 아키텍처 다이어그램
- Setup 상태 (RUM App 생성됨, Flag 등록됨, Agent 연결됨 등) 체크리스트

### 5. Quality Gates (모든 에이전트 공통)

- TypeScript strict mode 위반 금지
- `any` 타입 사용 금지
- 환경 변수 하드코딩 금지 (반드시 `.env` 분리)
- Feature Flag 평가 시 default value 누락 금지
- **`DD_API_KEY` + `DD_APP_KEY`만 입력하면 setup -> dev 실행까지 추가 설정 없이 동작해야 한다**

### 6. Agent Communication Protocol

에이전트 간 통신은 **파일 기반**으로 수행합니다.

```
workspace/
├── plan.md              # Planner -> Generator (제품 사양)
├── sprint_contract.md   # Generator <-> Evaluator (스프린트 계약)
├── eval_report.md       # Evaluator -> Generator (평가 결과)
├── iteration_log.md     # 전체 반복 이력
└── final_verdict.md     # Evaluator -> Orchestrator (최종 판정)
```

### 7. Iteration Rules

- 최대 반복 횟수: **5회**
- 각 반복마다 Generator는 eval_report.md를 읽고 개선
- Evaluator 점수가 4개 기준 모두 **8/10 이상**이면 조기 종료
- 동일 이슈가 3회 반복되면 Orchestrator가 개입하여 전략 변경 지시

### 8. Forbidden Patterns

- `// TODO`, `// FIXME` 주석 잔존 금지
- `console.log` 잔존 금지 (datadogRum 메서드로 대체)
- 인라인 스타일 금지 (Tailwind 클래스 사용)
- Flag key를 문자열 리터럴로 흩뿌리기 금지 (상수 파일에 집중)
- `enableExperimentalFeatures: ['feature_flags']` 누락 금지
