# Datadog Feature Flag + RUM Integration Guide

## 0. Automated Datadog Provisioning (Setup Script)

사용자는 `DD_API_KEY` + `DD_APP_KEY`만 .env에 입력한다. 나머지(RUM App, Client Token, Feature Flags)는 **setup script가 Datadog API를 호출하여 자동 생성**한다.

### 0-1. Datadog API Reference

#### RUM Application 생성

```bash
# POST /api/v2/rum/applications
curl -X POST "https://api.${DD_SITE}/api/v2/rum/applications" \
  -H "DD-API-KEY: ${DD_API_KEY}" \
  -H "DD-APPLICATION-KEY: ${DD_APP_KEY}" \
  -H "Content-Type: application/json" \
  -d '{
    "data": {
      "type": "rum_application_create",
      "attributes": {
        "name": "FF Harness Demo",
        "type": "browser"
      }
    }
  }'
```

**응답 구조** (핵심 필드):
```json
{
  "data": {
    "type": "rum_application",
    "id": "<rum-app-uuid>",
    "attributes": {
      "application_id": "<32자리 hex>",   // → VITE_DD_APPLICATION_ID
      "client_token": "pub<32자리 hex>",  // → VITE_DD_CLIENT_TOKEN
      "name": "FF Harness Demo",
      "type": "browser",
      "org_id": 12345,
      "is_active": true,
      "created_at": 1713000000,
      "updated_at": 1713000000
    }
  }
}
```

#### RUM Application 목록 조회 (중복 생성 방지)

```bash
# GET /api/v2/rum/applications
curl -X GET "https://api.${DD_SITE}/api/v2/rum/applications" \
  -H "DD-API-KEY: ${DD_API_KEY}" \
  -H "DD-APPLICATION-KEY: ${DD_APP_KEY}"
```

### 0-2. Setup Script 구현 패턴

```bash
#!/usr/bin/env bash
# setup.sh - Datadog 리소스 자동 프로비저닝
set -euo pipefail

ENV_FILE=".env"
DD_SITE="${DD_SITE:-datadoghq.com}"

# ── Step 0: .env에서 키 로드 ──
source "$ENV_FILE"
: "${DD_API_KEY:?DD_API_KEY is required in .env}"
: "${DD_APP_KEY:?DD_APP_KEY is required in .env}"

API_BASE="https://api.${DD_SITE}"
AUTH_HEADERS=(-H "DD-API-KEY: ${DD_API_KEY}" -H "DD-APPLICATION-KEY: ${DD_APP_KEY}")

# ── Step 1: 기존 RUM App 확인 (중복 방지) ──
echo "🔍 Checking existing RUM applications..."
EXISTING=$(curl -s -X GET "${API_BASE}/api/v2/rum/applications" \
  "${AUTH_HEADERS[@]}" | python3 -c "
import sys, json
apps = json.load(sys.stdin).get('data', [])
for app in apps:
    if app['attributes']['name'] == 'FF Harness Demo':
        a = app['attributes']
        print(f\"{a['application_id']}|{a['client_token']}\")
        break
" 2>/dev/null || echo "")

if [ -n "$EXISTING" ]; then
  APP_ID=$(echo "$EXISTING" | cut -d'|' -f1)
  CLIENT_TOKEN=$(echo "$EXISTING" | cut -d'|' -f2)
  echo "✅ Found existing RUM App: $APP_ID"
else
  # ── Step 2: RUM Application 생성 ──
  echo "📦 Creating RUM Application..."
  RESPONSE=$(curl -s -X POST "${API_BASE}/api/v2/rum/applications" \
    "${AUTH_HEADERS[@]}" \
    -H "Content-Type: application/json" \
    -d '{"data":{"type":"rum_application_create","attributes":{"name":"FF Harness Demo","type":"browser"}}}')

  APP_ID=$(echo "$RESPONSE" | python3 -c "import sys,json; print(json.load(sys.stdin)['data']['attributes']['application_id'])")
  CLIENT_TOKEN=$(echo "$RESPONSE" | python3 -c "import sys,json; print(json.load(sys.stdin)['data']['attributes']['client_token'])")
  echo "✅ Created RUM App: $APP_ID"
fi

# ── Step 3: .env에 자동 기록 ──
echo "📝 Updating .env with provisioned values..."

# 기존 VITE_ 값 제거 후 재기록
grep -v "^VITE_DD_APPLICATION_ID" "$ENV_FILE" | grep -v "^VITE_DD_CLIENT_TOKEN" > "${ENV_FILE}.tmp" || true
mv "${ENV_FILE}.tmp" "$ENV_FILE"

cat >> "$ENV_FILE" <<EOF
VITE_DD_APPLICATION_ID=${APP_ID}
VITE_DD_CLIENT_TOKEN=${CLIENT_TOKEN}
EOF

echo "✅ .env updated"

# ── Step 4: 검증 ──
echo ""
echo "═══════════════════════════════════════"
echo "  Setup Complete"
echo "═══════════════════════════════════════"
echo "  RUM App ID:     $APP_ID"
echo "  Client Token:   ${CLIENT_TOKEN:0:10}..."
echo "  Site:           $DD_SITE"
echo ""
echo "  Next: npm run dev"
echo "═══════════════════════════════════════"
```

### 0-3. package.json 스크립트 통합

```json
{
  "scripts": {
    "setup": "bash ../setup.sh",
    "setup:dev": "bash ../setup.sh && npm run dev",
    "dev": "vite",
    "build": "tsc && vite build"
  }
}
```

사용자 실행 흐름:
```bash
# 1. .env에 DD_API_KEY, DD_APP_KEY 입력
# 2. 원커맨드 실행
npm run setup:dev
# → RUM App 자동 생성 → Feature Flag 4개 자동 생성 → .env 완성 → dev server 시작
```

### 0-4. Feature Flag 자동 생성 API

setup.sh에서 4개 시나리오의 Feature Flag를 Datadog에 자동 등록한다.

#### API Reference

```bash
# POST /api/v2/feature-flags
# 인증: DD-API-KEY + DD-APPLICATION-KEY
# 주의: Accept 헤더 필수, value_type 대문자, key는 하이픈 사용
curl -X POST "https://api.${DD_SITE}/api/v2/feature-flags" \
  -H "Accept: application/json" \
  -H "Content-Type: application/json" \
  -H "DD-API-KEY: ${DD_API_KEY}" \
  -H "DD-APPLICATION-KEY: ${DD_APP_KEY}" \
  -d '{
    "data": {
      "type": "feature-flags",
      "attributes": {
        "key": "feature-payment-v2",
        "name": "Feature Payment V2",
        "description": "S1: Emergency Kill Switch - V2 결제 프로세서 활성화",
        "value_type": "BOOLEAN",
        "variants": [
          { "key": "enabled",  "name": "Enabled",  "value": "true" },
          { "key": "disabled", "name": "Disabled", "value": "false" }
        ],
        "default_variant_key": "disabled"
      }
    }
  }'
```

**API 호출 시 필수 사항:**
- `Accept: application/json` 헤더 누락 시 500 에러
- `type`: `"feature-flags"` (하이픈, 복수형)
- `value_type`: `"BOOLEAN"`, `"INTEGER"`, `"STRING"` (대문자)
- `key`: 하이픈 사용 권장 (`feature-payment-v2`, 언더스코어 아님)

#### 4개 시나리오 Flag 정의

```
┌────┬───────────────────────┬───────────┬─────────────────────────────────────────────────┐
│ ID │ key                   │ value_type│ variants                                        │
├────┼───────────────────────┼───────────┼─────────────────────────────────────────────────┤
│ S1 │ feature-payment-v2    │ BOOLEAN   │ enabled(true), disabled(false)                  │
│ S2 │ new-ui-rollout-percent│ INTEGER   │ pct-0(0), pct-10(10), pct-50(50), pct-100(100)  │
│ S3 │ premium-feature       │ BOOLEAN   │ enabled(true), disabled(false)                  │
│ S4 │ enable-premium-banner │ BOOLEAN   │ enabled(true), disabled(false)                  │
└────┴───────────────────────┴───────────┴─────────────────────────────────────────────────┘
```

#### 조회 (중복 방지)

```bash
# GET /api/v2/feature-flags?key=feature-payment-v2
# 이미 존재하면 생성 스킵
```

#### setup.sh에 추가할 로직

```bash
create_flag() {
  local KEY="$1" NAME="$2" DESC="$3" TYPE="$4" VARIANTS="$5" DEFAULT="$6"

  # 이미 존재하는지 확인
  EXISTS=$(curl -s "${API_BASE}/api/v2/feature-flags?key=${KEY}" \
    "${AUTH_HEADERS[@]}" | python3 -c "
import sys, json
flags = json.load(sys.stdin).get('data', [])
for f in flags:
    if f['attributes']['key'] == '${KEY}':
        print('yes')
        break
" 2>/dev/null || echo "")

  if [ "$EXISTS" = "yes" ]; then
    ok "${KEY} already exists"
    return
  fi

  curl -s -X POST "${API_BASE}/api/v2/feature-flags" \
    "${AUTH_HEADERS[@]}" \
    -H "Content-Type: application/json" \
    -d "{
      \"data\": {
        \"type\": \"feature-flags\",
        \"attributes\": {
          \"key\": \"${KEY}\",
          \"name\": \"${NAME}\",
          \"description\": \"${DESC}\",
          \"value_type\": \"${TYPE}\",
          \"variants\": ${VARIANTS},
          \"default_variant_key\": \"${DEFAULT}\"
        }
      }
    }" > /dev/null

  ok "${KEY} created"
}

BOOL_VARIANTS='[{"key":"enabled","name":"Enabled","value":"true"},{"key":"disabled","name":"Disabled","value":"false"}]'
INT_VARIANTS='[{"key":"pct-0","name":"0%","value":"0"},{"key":"pct-10","name":"10%","value":"10"},{"key":"pct-50","name":"50%","value":"50"},{"key":"pct-100","name":"100%","value":"100"}]'

create_flag "feature-payment-v2"    "Payment V2"        "S1: Kill Switch"       "BOOLEAN" "$BOOL_VARIANTS" "disabled"
create_flag "new-ui-rollout-percent" "UI Rollout %"      "S2: Progressive Rollout" "INTEGER" "$INT_VARIANTS"  "pct-0"
create_flag "premium-feature"       "Premium Feature"    "S3: User Targeting"    "BOOLEAN" "$BOOL_VARIANTS" "disabled"
create_flag "enable-premium-banner" "Premium Banner"     "S4: A/B Test"          "BOOLEAN" "$BOOL_VARIANTS" "disabled"
```

### 0-5. Backend Flag Control Proxy API

사용자가 Datadog 대시보드에 접속하지 않고 데모 앱에서 플래그를 제어할 수 있도록, **Backend가 Datadog Feature Flag API를 프록시**한다.

#### Spring Boot Controller

```java
// controller/FlagController.java
@RestController
@RequestMapping("/api/v1/flags")
public class FlagController {

    // DD_API_KEY, DD_APP_KEY, DD_SITE를 application.yml 또는 환경변수에서 주입

    // 전체 플래그 목록 + 현재 값
    @GetMapping
    public ResponseEntity<?> listFlags() {
        // GET https://api.{DD_SITE}/api/v2/feature-flags
        // 응답에서 key, value_type, variants, default_variant_key 추출
    }

    // 플래그 값 변경 (boolean toggle 또는 number/string set)
    @PutMapping("/{key}")
    public ResponseEntity<?> updateFlag(
        @PathVariable String key,
        @RequestBody Map<String, String> body  // { "variant_key": "enabled" } 또는 { "variant_key": "pct-50" }
    ) {
        // 1. GET /api/v2/feature-flags?key={key} → flag ID 조회
        // 2. Boolean → POST .../enable 또는 .../disable
        // 3. enable 후 PUT .../allocations로 target variant에 100% weight
        // 4. allocation key는 매번 UUID suffix → 409 방지
        // 3. 변경 결과 반환
    }

    // 플래그를 기본값으로 초기화
    @PostMapping("/{key}/reset")
    public ResponseEntity<?> resetFlag(@PathVariable String key) {
        // default_variant_key를 원래 기본값("disabled" 또는 "pct-0")으로 복원
    }
}
```

#### Datadog Feature Flag API 상세

플래그 값 변경에 사용하는 핵심 API:

```bash
# 플래그 목록 조회
GET /api/v2/feature-flags?key={key}
→ response.data[0].id (플래그 UUID)
→ response.data[0].attributes.key, .variants, .default_variant_key

# Boolean flag 토글: 환경 enable/disable
POST /api/v2/feature-flags/{flag_id}/environments/{env_id}/enable
POST /api/v2/feature-flags/{flag_id}/environments/{env_id}/disable

# Variant weight 변경 (Integer/String flag 또는 enable 후 allocation 설정)
# 주의: allocation key가 이미 존재하면 409. 매번 UUID suffix를 붙여서 고유 key 생성
PUT /api/v2/feature-flags/{flag_id}/environments/{env_id}/allocations
{
  "data": [{
    "type": "allocations",
    "attributes": {
      "key": "allocation-default-{uuid-8자리}",
      "name": "Default",
      "type": "FEATURE_GATE",
      "targeting_rules": [],
      "variant_weights": [
        { "variant_id": "{enabled_id}", "value": 100 },
        { "variant_id": "{disabled_id}", "value": 0 }
      ]
    }
  }]
}

# 검증된 Datadog API 응답 구조 (Generator 필독):
# - feature_flag_environments는 **List** (배열), Map이 아님
#   → List<Map> 으로 캐스팅, 환경 ID는 각 항목의 "environment_id" 필드
# - value_type 필드명은 "value_type" (NOT "kind")
# - variant_weights의 필드: "variant_id" + "value" (NOT "variant_key" + "weight")
# - flag 검색: GET /api/v2/feature-flags?key={key} (NOT filter[tags])
# - updateFlag request body: { "variant_key": "enabled" } (언더스코어, NOT 카멜케이스)
#
# 검증된 API 동작 규칙 (15회 스프린트 결과):
# - PATCH /feature-flags/{id} → 404 (사용 불가)
# - PUT /feature-flags/{id} → 200이지만 default_variant_key 변경 효과 없음
# - POST .../enable → 환경 status를 ENABLED로 전환 (핵심!)
# - POST .../disable → 환경 status를 DISABLED로 전환 (핵심!)
# - PUT .../allocations → variant weight 설정. allocation key 중복 시 409
#   → UUID suffix로 매번 고유 key 생성하면 해결
```

#### 시나리오 페이지 내 플래그 제어 UI

각 시나리오 페이지에 **플래그 제어 버튼을 직접 배치**한다. Admin 페이지로 이동할 필요 없음.

```
S1 Kill Switch 페이지:
┌──────────────────────────────────────────┐
│ 플래그 제어                              │
│  [V2 활성화]  [킬 스위치 발동(OFF)]       │
│  현재 상태: ● DISABLED                   │
└──────────────────────────────────────────┘

S2 Progressive Rollout 페이지:
┌──────────────────────────────────────────┐
│ 롤아웃 비율 변경                          │
│  [0%]  [10%]  [50%]  [100%]             │
│  현재: ████░░░░░░ 10%                    │
└──────────────────────────────────────────┘

S4 A/B Banner 페이지:
┌──────────────────────────────────────────┐
│ 배너 변경                                │
│  [Premium ON]  [Standard ON]             │
│  현재: Standard Banner                   │
└──────────────────────────────────────────┘
```

버튼 클릭 → `PUT /api/v1/flags/{key}` → Backend → Datadog API → 3초 내 UI 반영

### 0-6. Demo Page - 구성 정보 시각화

앱의 Home 또는 전용 `/setup` 페이지에 다음을 표시한다:

#### Setup Status 체크리스트

```
┌─────────────────────────────────────────────────────────┐
│  Setup Status                                           │
├─────────────────────────────────────────────────────────┤
│  ✅ DD_API_KEY         configured                       │
│  ✅ RUM Application    FF Harness Demo (app_id: a1b2..) │
│  ✅ Client Token       pub3f8c...                       │
│  ✅ Feature Flags      4 flags registered               │
│  ⬜ DD Agent           not connected (optional)         │
├─────────────────────────────────────────────────────────┤
│  Mode: Datadog Live    Site: datadoghq.com              │
└─────────────────────────────────────────────────────────┘
```

#### Architecture Diagram

```
┌─────────────┐     ┌──────────────────┐     ┌──────────────────┐
│   Browser   │────▶│  Datadog RUM     │────▶│  Datadog Platform│
│ (React App) │     │  SDK + OpenFeature│     │  - RUM Dashboard │
│             │     │                  │     │  - Feature Flags  │
│  S1: Kill   │◀───│  Flag Evaluation │◀───│  - Flag Mgmt     │
│  S2: Roll   │     │  (3s polling)    │     │                  │
│  S3: Target │     └──────────────────┘     └──────────────────┘
│  S4: A/B    │                                       │
│             │     ┌──────────────────┐              │
│             │────▶│  Spring Boot API │──── dd-agent ─┘
│             │     │  /api/v1/payment │  (APM traces)
└─────────────┘     └──────────────────┘
```

#### Flag Configuration Table

각 시나리오가 어떤 플래그를 사용하고, 현재 값이 무엇인지 실시간 표시:

```
┌────┬──────────────────────┬─────────┬────────┬─────────────────────┐
│ ID │ Flag Key             │ Type    │ Value  │ Scenario            │
├────┼──────────────────────┼─────────┼────────┼─────────────────────┤
│ S1 │ feature-payment-v2   │ BOOLEAN │ false  │ Emergency Kill Switch│
│ S2 │ new-ui-rollout-percent│ INTEGER │ 0      │ Progressive Rollout │
│ S3 │ premium-feature      │ BOOLEAN │ false  │ User Targeting      │
│ S4 │ enable-premium-banner│ BOOLEAN │ false  │ A/B Test Banner     │
└────┴──────────────────────┴─────────┴────────┴─────────────────────┘
```

## 1. SDK 초기화 패턴

### RUM 초기화 (필수 선행)

```typescript
// src/datadog.ts
import { datadogRum } from '@datadog/browser-rum';

export function initDatadog(): void {
  datadogRum.init({
    applicationId: import.meta.env.VITE_DD_APPLICATION_ID,
    clientToken: import.meta.env.VITE_DD_CLIENT_TOKEN,
    site: import.meta.env.VITE_DD_SITE || 'datadoghq.com',
    service: 'ff-harness-demo',
    env: import.meta.env.VITE_DD_ENV || 'demo',
    version: '1.0.0',
    sessionSampleRate: 100,
    sessionReplaySampleRate: 100,
    trackUserInteractions: true,
    trackResources: true,
    trackLongTasks: true,
    enableExperimentalFeatures: ['feature_flags'], // 필수!
  });
}
```

### OpenFeature + Datadog Provider 초기화

```typescript
import { OpenFeature } from '@openfeature/web-sdk';
import { DatadogProvider } from '@datadog/openfeature-browser';

export async function initFeatureFlags(context?: Record<string, string>): Promise<void> {
  // 필수: clientToken, site, applicationId, env를 모두 전달해야 함
  // env 누락 시 dd_env= 빈값으로 precompute-assignments 400 에러 발생
  // env 값은 Datadog Feature Flag Environment의 queries와 매칭되어야 함
  //   → Development 환경 queries에 "demo"가 포함되어야 dd_env=demo가 동작
  //   → setup.sh에서 PUT /api/v2/feature-flags/environments/{id} 로 queries 설정
  //   → queries 미설정 시 precompute-assignments 404 에러
  //
  // 중요: OpenFeature SDK는 초기화 시 1회만 precompute-assignments를 호출함
  // → 플래그 변경 후 UI 반영을 위해 OpenFeature.setContext()로 context를 갱신해야 함
  // → onContextChange가 트리거되어 precompute-assignments를 다시 호출
  // → flag-api.ts의 updateFlag()에서 _refreshTs를 변경하여 자동 갱신 구현
  //
  // SDK IndexedDB 캐시 문제:
  // → SDK는 precompute 결과를 IndexedDB에 캐시함
  // → 이전 세션에서 flag를 enable했으면, 새 페이지 로드 시 캐시된 enabled 값이 반환됨
  // → 해결: initFeatureFlags()에서 초기 context에 _initTs: Date.now()를 포함
  // → 매 페이지 로드마다 context가 달라지므로 fresh fetch가 강제됨
  const provider = new DatadogProvider({
    clientToken: import.meta.env.VITE_DD_CLIENT_TOKEN,
    site: import.meta.env.VITE_DD_SITE || 'datadoghq.com',
    applicationId: import.meta.env.VITE_DD_APPLICATION_ID,
    env: import.meta.env.VITE_DD_ENV || 'demo',
  });
  await OpenFeature.setProviderAndWait(provider);

  if (context) {
    await OpenFeature.setContext({
      targetingKey: context.targetingKey || crypto.randomUUID(),
      ...context,
    });
  }
}
```

## 2. Flag 평가 패턴

### Helper Functions

```typescript
const client = OpenFeature.getClient();

export function getBooleanFlag(key: string, defaultValue: boolean = false): boolean {
  return client.getBooleanValue(key, defaultValue);
}

export function getStringFlag(key: string, defaultValue: string = ''): string {
  return client.getStringValue(key, defaultValue);
}

export function getNumberFlag(key: string, defaultValue: number = 0): number {
  return client.getNumberValue(key, defaultValue);
}
```

### FeatureBoundary 컴포넌트 (권장 패턴)

```tsx
interface FeatureBoundaryProps {
  flag: string;
  enabled: React.ReactNode;
  disabled: React.ReactNode;
  pollInterval?: number; // ms, default 5000
}

export function FeatureBoundary({ flag, enabled, disabled, pollInterval = 5000 }: FeatureBoundaryProps) {
  const [isEnabled, setIsEnabled] = useState(false);

  useEffect(() => {
    const check = () => {
      const value = getBooleanFlag(flag);
      setIsEnabled(value);
    };
    check();
    const timer = setInterval(check, pollInterval);
    return () => clearInterval(timer);
  }, [flag, pollInterval]);

  return <>{isEnabled ? enabled : disabled}</>;
}
```

## 3. User Context & Targeting

```typescript
// 사용자 컨텍스트 설정 (타겟팅 룰 평가에 사용)
export function setFeatureFlagContext(context: Record<string, string>): void {
  OpenFeature.setContext({
    targetingKey: context.userId || context.targetingKey,
    ...context,
  });
}

// RUM 사용자 식별 (세션 리플레이에서 사용자 추적)
export function setRumUser(user: { id: string; plan?: string; email?: string; region?: string }): void {
  datadogRum.setUser({
    id: user.id,
    plan: user.plan,
    email: user.email,
    region: user.region,
  });
}
```

## 4. Scenario별 구현 패턴 + 인앱 한글 테스트 가이드

각 시나리오 페이지에 **접이식 한글 테스트 가이드 패널**을 반드시 포함한다. 가이드는 두 파트로 구성: (1) Datadog에서 할 일, (2) 데모 앱에서 확인할 것.

### 가이드 UI 컴포넌트 패턴

```tsx
// src/components/TestGuide.tsx
interface TestStep {
  location: 'datadog' | 'app';   // 어디서 수행하는 단계인지
  action: string;                 // 수행할 작업
  expected: string;               // 기대 결과
}

interface TestGuideProps {
  datadogSetup: string[];         // Datadog에서 사전 설정할 내용
  steps: TestStep[];              // 단계별 테스트 순서
}

// 접이식(collapsible) 패널로 구현
// 기본 상태: 접혀있음 (토글 버튼으로 펼침)
// 'datadog' 스텝은 보라색 아이콘, 'app' 스텝은 파란색 아이콘으로 구분
```

### S1: Emergency Kill Switch

구현 패턴:
```
[정상] flag ON  -> V2 Payment Processor -> 에러 발생 시 즉시 flag OFF
[복구] flag OFF -> Legacy Processor -> 안정 동작 확인
```

- 핵심: flag OFF 전환 후 **다음 폴링 주기 내** UI 자동 전환
- RUM에 `datadogRum.addError()` 로 V2 에러 리포트
- `datadogRum.addAction('kill_switch_activated')` 이벤트 기록

**인앱 테스트 가이드 (한글, 시나리오 페이지에 내장):**

```
사전 설정:
  • setup.sh 실행 시 자동 완료 (플래그 생성 + 기본값 설정)

테스트 순서: (모두 데모 앱 안에서 수행)
  Step 1 [데모 앱]  "Feature Flag Enable" 버튼을 클릭합니다
  Step 2 [데모 앱]   금액에 1000을 입력하고 결제를 실행합니다 → 에러 발생 (V2는 900 초과 시 장애)
  Step 3 [데모 앱]   Active Processor가 "V2 Modern Processor"로 표시되는지 확인합니다
  Step 4 [데모 앱]   금액에 1000을 입력하고 결제를 실행합니다 → 에러가 발생합니다
  Step 5 [데모 앱]  "Kill Switch" 버튼(빨간색)을 클릭합니다 → 즉시 비활성화
  Step 6 [데모 앱]   "Legacy Processor"로 자동 전환되는지 확인합니다
  Step 7 [데모 앱]   같은 금액(1000)으로 다시 결제합니다 → 정상 성공합니다
```

### S2: Progressive Rollout

구현 패턴:
```
[단계] 0% -> 10% -> 50% -> 100%
[판별] targetingKey 해시 기반으로 사용자별 일관된 버킷 배정
```

- String variant (`old` | `new`)와 Number (0-100) 이중 평가
- 해시 기반 버킷팅으로 같은 사용자는 항상 동일 variant 수신

**인앱 테스트 가이드:**

```
사전 설정:
  • setup.sh 실행 시 자동 완료

테스트 순서:
  Step 1 [데모 앱]  "10%" 버튼을 클릭합니다
  Step 2 [데모 앱]   Rollout Configuration 바가 10%로 표시되는지 확인합니다
  Step 3 [데모 앱]   버킷 그리드에서 10개의 셀(0~9)이 파란색으로 활성화되는지 확인합니다
  Step 4 [데모 앱]   Sample User Buckets에서 bob-001(버킷1), alice-001(버킷4)이 "New UI"인지 확인합니다
  Step 5 [데모 앱]  "50%" 버튼을 클릭합니다
  Step 6 [데모 앱]   기존 "New UI" 사용자는 여전히 "New UI"이고, 추가 사용자가 포함되는지 확인합니다
  Step 7 [데모 앱]  "100%" 버튼을 클릭합니다
  Step 8 [데모 앱]   모든 사용자가 "New UI", UI Preview가 모던 디자인으로 전환되는지 확인합니다
```

### S3: User Targeting

구현 패턴:
```
[규칙] premium-feature flag ON + plan === 'vip' → Premium Dashboard
[규칙] premium-feature flag ON + plan === 'free' → Standard Dashboard (Upgrade 안내)
[규칙] premium-feature flag OFF → 모든 사용자 Standard Dashboard
```

- Flag가 ON이어도 **plan 속성에 따라 분기** (flag + context 조합)
- `setFeatureFlagContext({ plan: 'vip', userId: 'user-vip' })` 호출 후 평가
- RUM `setUser()`와 동기화하여 Session Replay에서 추적 가능
- 대시보드 표시 조건: `isPremium && selectedUser.plan === 'vip'`

**인앱 테스트 가이드:**

```
사전 설정:
  • setup.sh 실행 시 자동 완료 (premium-feature 플래그 + 기본값 false)

테스트 순서:
  Step 1 [데모 앱]  "Premium 활성화" 버튼을 클릭합니다 (premium-feature → enabled)
  Step 2 [데모 앱]  "user-vip (VIP)" 프리셋을 클릭합니다
  Step 3 [데모 앱]   Premium Access: GRANTED, 보라색 "Premium Dashboard" 확인
  Step 4 [데모 앱]  "user-001 (Free)" 프리셋을 클릭합니다
  Step 5 [데모 앱]   Premium Access: DENIED, "Standard Dashboard" + "Upgrade to VIP" 확인
  Step 6 [데모 앱]  "Premium 비활성화" 버튼을 클릭합니다 (premium-feature → disabled)
  Step 7 [데모 앱]  "user-vip (VIP)" 프리셋을 다시 클릭합니다
  Step 8 [데모 앱]   VIP도 "Standard Dashboard" 확인 (Flag OFF → 전체 비활성)
```

### S4: A/B Test Banner + RUM Analytics

구현 패턴:
```
[A군] enable-premium-banner: true  -> PremiumBanner (보라색 그라디언트, 20% 할인)
[B군] enable-premium-banner: false -> StandardBanner (블루/그레이, 5% 할인)

[RUM 이벤트]
  banner_impression: { variant: "premium" | "standard" }  → 배너 노출 시
  banner_click:      { variant: "premium" | "standard" }  → 배너 클릭 시

[인앱 메트릭 비교]
  variant별 impressions, clicks, CTR(%) 실시간 집계
  → "어떤 배너가 더 효과적인가?"를 데모 페이지에서 직접 확인
```

S4 페이지 구성:
1. **Flag Control** — Premium ON / Standard ON 버튼
2. **Live Banner** — FeatureBoundary로 variant 표시, 클릭 가능
3. **RUM Metrics 대시보드** (신규) — variant별 Impressions, Clicks, CTR 비교 테이블
4. **Event Log** (신규) — 최근 RUM 이벤트 20건 실시간 표시 (timestamp, event, variant)
5. **Side-by-Side Preview** — 두 배너 미리보기

구현 세부사항:
- `banner_impression`, `banner_click` 이벤트는 기존대로 `trackAction()`으로 Datadog RUM에 전송
- 동시에 앱 내 메모리(state)에도 variant별 카운트 기록
- CTR = clicks / impressions × 100 (impressions가 0이면 0%)
- Event Log는 `{ timestamp, event, variant }` 배열, 최신순 정렬, 최대 20건
- 페이지 새로고침 시 카운트/로그 초기화 (세션 기준)

**인앱 테스트 가이드:**

```
사전 설정:
  • setup.sh 실행 시 자동 완료

테스트 순서:
  Step 1 [데모 앱]  "Premium ON" 버튼을 클릭합니다
  Step 2 [데모 앱]   Premium Banner가 표시되고, RUM Metrics에 impression +1 확인
  Step 3 [데모 앱]   배너를 3회 클릭합니다 → clicks가 3으로 증가
  Step 4 [데모 앱]  "Standard ON" 버튼을 클릭합니다
  Step 5 [데모 앱]   Standard Banner가 표시되고, impression +1 확인
  Step 6 [데모 앱]   배너를 1회 클릭합니다 → clicks가 1로 증가
  Step 7 [데모 앱]   RUM Metrics에서 CTR 비교: Premium > Standard 확인
  Step 8 [데모 앱]   Event Log에서 이벤트 흐름이 시간순으로 표시되는지 확인
```

## 5. Backend Integration (Spring Boot)

### Datadog Java Agent 설정

```dockerfile
# Dockerfile
RUN wget -O /app/dd-java-agent.jar https://dtdg.co/latest-java-tracer
ENTRYPOINT ["java", "-javaagent:/app/dd-java-agent.jar", "-jar", "app.jar"]
```

### application.yml

```yaml
server:
  port: 8080
management:
  endpoints:
    web:
      exposure:
        include: health,info
```

### Kill Switch 테스트용 API

```java
@PostMapping("/api/v1/payment/execute")
public ResponseEntity<PaymentResponse> execute(@RequestBody PaymentRequest req) {
    if (req.isUseV2() && req.getAmount() > 900) {
        throw new RuntimeException("V2 processor critical failure");
    }
    // Legacy processor always succeeds
    return ResponseEntity.ok(new PaymentResponse("success", "legacy", UUID.randomUUID().toString()));
}
```

## 6. Docker Compose 구성

```yaml
services:
  dd-agent:
    image: datadog/agent:7
    ports: ["8126:8126", "8125:8125/udp"]
    environment:
      - DD_API_KEY=${DD_API_KEY}
      - DD_SITE=${DD_SITE}
      - DD_APM_ENABLED=true

  api-server:
    build: ./backend
    ports: ["8080:8080"]
    environment:
      - DD_AGENT_HOST=dd-agent
      - DD_SERVICE=ff-harness-api
    depends_on: [dd-agent]

  web-client:
    build: ./frontend
    ports: ["3000:80"]
    depends_on: [api-server]
```

## 7. Anti-Patterns (금지 사항)

| Anti-Pattern | 올바른 방법 |
|-------------|-----------|
| Flag key를 컴포넌트마다 문자열로 직접 사용 | `constants/flags.ts`에 상수 정의 후 import |
| RUM 초기화 전 flag 평가 | `initDatadog()` -> `initFeatureFlags()` 순서 보장 |
| Flag 변경을 페이지 새로고침에 의존 | Polling (3-5초) 또는 이벤트 리스너 사용 |
| 에러를 `console.error`로만 출력 | `datadogRum.addError(error)` 병행 |
| Default value 없이 flag 평가 | 항상 fallback default 제공 |
| **RUM App ID, Client Token을 사용자가 수동으로 찾아서 입력** | **setup.sh가 API로 자동 생성하여 .env에 기록** |
| **Feature Flag를 Datadog 대시보드에서 수동 생성** | **setup.sh가 API로 자동 등록** |
| **구성 상태를 터미널에서만 확인 가능** | **Demo 페이지에서 Setup Status, Flag 구성, 아키텍처를 시각화** |
