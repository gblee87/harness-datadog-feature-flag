# Product Specification

## Vision

Datadog Feature Flag의 4가지 핵심 패턴(Kill Switch, Progressive Rollout, User Targeting, A/B Test)을 하나의 앱에서 체험할 수 있는 인터랙티브 데모. DevOps/SRE 엔지니어가 "왜 Feature Flag를 써야 하는가"를 코드 한 줄 없이 이해할 수 있도록 한다.

## Target User

- DevOps / SRE 엔지니어 (Feature Flag 도입 검토 중)
- Frontend 개발자 (RUM + Flag 연동 방법 학습)
- 기술 영업 (고객 데모용)

## Feature Map

### Feature 1: Emergency Kill Switch (S1)

- **목적**: 새 결제 프로세서(V2) 장애 발생 시 코드 배포 없이 즉시 복구
- **Flag Key**: `feature-payment-v2`
- **Flag Type**: Boolean
- **사용자 흐름**:
  1. Flag ON 상태에서 V2 결제 실행 -> 일정 확률로 에러 발생
  2. 에러 발생 시 RUM에 자동 리포트
  3. Admin에서 Flag OFF 전환
  4. 다음 폴링 주기(3초) 내 자동으로 Legacy 프로세서로 전환
  5. 결제 정상 동작 확인
- **성공 기준**: Flag OFF 후 3초 이내에 UI가 Legacy로 전환되고, 에러 없이 결제 성공
- **RUM 연동**: `payment_error` (addError), `kill_switch_activated` (addAction), `payment_success` (addAction)

### Feature 2: Progressive Rollout (S2)

- **목적**: 새 UI를 0% -> 10% -> 50% -> 100% 단계적으로 배포
- **Flag Key**: `new-ui-rollout` (String), `new-ui-rollout-percent` (Number)
- **Flag Type**: String (`old` | `new`) + Number (0-100)
- **사용자 흐름**:
  1. 현재 rollout 퍼센티지 확인
  2. 사용자 ID 기반 해시로 버킷 배정
  3. 버킷이 rollout % 이내면 New UI, 아니면 Old UI 표시
  4. 여러 사용자 ID로 전환하며 일관성 확인
- **성공 기준**: 동일 사용자는 항상 같은 variant, rollout % 변경 시 대상 범위 변화
- **RUM 연동**: `ui_variant_assigned` (addAction with variant attribute)

### Feature 3: User Targeting (S3)

- **목적**: VIP 사용자에게만 프리미엄 기능 노출
- **Flag Key**: `premium-feature`
- **Flag Type**: Boolean + Context (plan attribute)
- **사용자 흐름**:
  1. 사용자 프리셋 선택 (VIP / Free / Custom)
  2. 선택한 사용자로 context 설정
  3. Flag 평가 -> VIP면 프리미엄 대시보드, Free면 기본 대시보드
  4. RUM User에 plan 속성 바인딩
- **성공 기준**: user-vip -> premium-feature: true, user-001 -> premium-feature: false
- **RUM 연동**: `premium_access_granted` / `premium_access_denied` (addAction)

### Feature 4: A/B Test Banner (S4)

- **목적**: 두 가지 배너 디자인의 클릭률/전환율 비교
- **Flag Key**: `enable-premium-banner`
- **Flag Type**: Boolean
- **사용자 흐름**:
  1. Flag 값에 따라 PremiumBanner(보라색, 20% 할인) 또는 StandardBanner(블루, 5% 할인) 표시
  2. 배너 노출 시 impression 이벤트 전송
  3. 배너 클릭 시 click 이벤트 전송
  4. RUM에서 variant별 메트릭 수집
- **성공 기준**: 두 variant가 시각적으로 명확히 구분되고, 각각 올바른 이벤트 전송
- **RUM 연동**: `banner_impression` (addAction with variant), `banner_click` (addAction with variant)

### Feature 5: Admin Console

- **목적**: 실시간 플래그 상태 모니터링 + 사용자 시뮬레이션 + 이벤트 트리거
- **구성요소**:
  - Flag Monitor: 모든 플래그의 현재 값 실시간 표시 (3초 갱신)
  - User Simulator: 프리셋(VIP/Free) 또는 커스텀 사용자 ID로 전환
  - Event Trigger: 수동 RUM 이벤트 발생 (page view, purchase, error)
  - Iteration Log Viewer: 하네스 실행 이력 표시

## Page Structure

```
/ (Home)           -> 프로젝트 소개 + 4개 시나리오 카드 (네비게이션)
/scenario/1        -> S1: Kill Switch 체험
/scenario/2        -> S2: Progressive Rollout 체험
/scenario/3        -> S3: User Targeting 체험
/scenario/4        -> S4: A/B Banner 체험
/admin             -> Admin Console
```

## Data Flow

```
[Browser]
  ├── Datadog RUM SDK --> Datadog Platform (세션, 에러, 액션)
  ├── OpenFeature SDK --> Datadog Feature Flag (플래그 평가)
  └── REST API        --> Spring Boot Backend
                            ├── /api/v1/user-context (사용자 정보)
                            ├── /api/v1/payment/execute (결제 실행)
                            └── dd-java-agent --> Datadog APM (트레이스)
```

## Technical Decisions

- **OpenFeature + DatadogProvider**: 벤더 중립 API로 Flag 평가, 향후 다른 provider로 교체 용이
- **Polling (3초)**: SDK가 이벤트 기반 미지원이므로, 데모 반응성을 위해 3초 주기 채택
- **Spring Boot Backend**: Datadog Java Agent로 APM 트레이스 자동 수집, 결제 시뮬레이션용
- **Docker Compose**: dd-agent + api-server + web-client 3-tier, 원커맨드 실행

## Out of Scope

- 실제 Datadog 대시보드 구성 (계정 필요)
- 실제 결제 처리 (시뮬레이션만)
- 사용자 인증/인가 (데모이므로 프리셋 사용자로 대체)
- 데이터베이스 (in-memory로 처리)
- CI/CD 파이프라인
