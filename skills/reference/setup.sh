#!/usr/bin/env bash
# ══════════════════════════════════════════════════════════════
# Datadog Feature Flag Demo - Automated Provisioning
#
# 사용자 입력: DD_API_KEY, DD_APP_KEY (in .env)
# 자동 생성:   RUM Application, Client Token, Feature Flags
# ══════════════════════════════════════════════════════════════
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
ENV_FILE="${SCRIPT_DIR}/.env"
APP_NAME="FF Harness Demo"
DD_SITE="${DD_SITE:-datadoghq.com}"

# ── Colors ──
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
CYAN='\033[0;36m'
NC='\033[0m'

log()  { echo -e "${CYAN}[setup]${NC} $1"; }
ok()   { echo -e "${GREEN}  ✅ $1${NC}"; }
warn() { echo -e "${YELLOW}  ⚠️  $1${NC}"; }
fail() { echo -e "${RED}  ❌ $1${NC}"; exit 1; }

# ══════════════════════════════════════════════════════════════
# Step 0: Load .env
# ══════════════════════════════════════════════════════════════
if [ ! -f "$ENV_FILE" ]; then
  fail ".env file not found at $ENV_FILE"
fi

set -a
source "$ENV_FILE"
set +a

: "${DD_API_KEY:?DD_API_KEY is required in .env}"
: "${DD_APP_KEY:?DD_APP_KEY is required in .env}"
DD_SITE="${DD_SITE:-datadoghq.com}"

API_BASE="https://api.${DD_SITE}"

log "Datadog Site: ${DD_SITE}"
log "API Base: ${API_BASE}"
echo ""

# ══════════════════════════════════════════════════════════════
# Step 1: Validate API credentials
# ══════════════════════════════════════════════════════════════
log "Step 1/5: Validating API credentials..."

VALIDATE_RESPONSE=$(curl -s -o /dev/null -w "%{http_code}" \
  -X GET "${API_BASE}/api/v1/validate" \
  -H "DD-API-KEY: ${DD_API_KEY}")

if [ "$VALIDATE_RESPONSE" != "200" ]; then
  fail "DD_API_KEY validation failed (HTTP ${VALIDATE_RESPONSE}). Check your API key."
fi
ok "DD_API_KEY is valid"

APP_VALIDATE=$(curl -s -o /dev/null -w "%{http_code}" \
  -X GET "${API_BASE}/api/v1/validate" \
  -H "DD-API-KEY: ${DD_API_KEY}" \
  -H "DD-APPLICATION-KEY: ${DD_APP_KEY}")

if [ "$APP_VALIDATE" != "200" ]; then
  fail "DD_APP_KEY validation failed (HTTP ${APP_VALIDATE}). Check your Application key."
fi
ok "DD_APP_KEY is valid"
echo ""

# ══════════════════════════════════════════════════════════════
# Step 2: Create or find RUM Application
# ══════════════════════════════════════════════════════════════
log "Step 2/5: Provisioning RUM Application..."

# Check for existing app with same name
EXISTING=$(curl -s -X GET "${API_BASE}/api/v2/rum/applications" \
  -H "DD-API-KEY: ${DD_API_KEY}" \
  -H "DD-APPLICATION-KEY: ${DD_APP_KEY}" \
  | python3 -c "
import sys, json
try:
    data = json.load(sys.stdin).get('data', [])
    for app in data:
        attrs = app.get('attributes', {})
        if attrs.get('name') == '${APP_NAME}' and attrs.get('type') == 'browser':
            print(f\"{attrs['application_id']}|{attrs['client_token']}\")
            break
except Exception:
    pass
" 2>/dev/null || echo "")

if [ -n "$EXISTING" ]; then
  APP_ID=$(echo "$EXISTING" | cut -d'|' -f1)
  CLIENT_TOKEN=$(echo "$EXISTING" | cut -d'|' -f2)
  ok "Found existing RUM App: ${APP_NAME}"
  log "  Application ID: ${APP_ID}"
  log "  Client Token:   ${CLIENT_TOKEN:0:10}..."
else
  # Create new RUM Application
  CREATE_RESPONSE=$(curl -s -X POST "${API_BASE}/api/v2/rum/applications" \
    -H "DD-API-KEY: ${DD_API_KEY}" \
    -H "DD-APPLICATION-KEY: ${DD_APP_KEY}" \
    -H "Content-Type: application/json" \
    -d "{
      \"data\": {
        \"type\": \"rum_application_create\",
        \"attributes\": {
          \"name\": \"${APP_NAME}\",
          \"type\": \"browser\"
        }
      }
    }")

  APP_ID=$(echo "$CREATE_RESPONSE" | python3 -c "
import sys, json
data = json.load(sys.stdin)
print(data['data']['attributes']['application_id'])
" 2>/dev/null) || fail "Failed to create RUM Application. Response: ${CREATE_RESPONSE}"

  CLIENT_TOKEN=$(echo "$CREATE_RESPONSE" | python3 -c "
import sys, json
data = json.load(sys.stdin)
print(data['data']['attributes']['client_token'])
" 2>/dev/null) || fail "Failed to extract client_token"

  ok "Created RUM App: ${APP_NAME}"
  log "  Application ID: ${APP_ID}"
  log "  Client Token:   ${CLIENT_TOKEN:0:10}..."
fi
echo ""

# ══════════════════════════════════════════════════════════════
# Step 3: Create Feature Flags
# ══════════════════════════════════════════════════════════════
log "Step 3/5: Creating Feature Flags..."

create_flag() {
  local KEY="$1" NAME="$2" DESC="$3" TYPE="$4" VARIANTS="$5" DEFAULT="$6"

  # Check if flag already exists (including archived)
  local FLAG_INFO
  FLAG_INFO=$(curl -s -X GET "${API_BASE}/api/v2/feature-flags?key=${KEY}" \
    -H "Accept: application/json" \
    -H "DD-API-KEY: ${DD_API_KEY}" \
    -H "DD-APPLICATION-KEY: ${DD_APP_KEY}" \
    | python3 -c "
import sys, json
flags = json.load(sys.stdin).get('data', [])
for f in flags:
    if f.get('attributes', {}).get('key') == '${KEY}':
        archived = f['attributes'].get('archived_at') is not None
        print(f'{f[\"id\"]}|{\"archived\" if archived else \"active\"}')
        break
" 2>/dev/null || echo "")

  if [ -n "$FLAG_INFO" ]; then
    local FLAG_ID FLAG_STATE
    FLAG_ID=$(echo "$FLAG_INFO" | cut -d'|' -f1)
    FLAG_STATE=$(echo "$FLAG_INFO" | cut -d'|' -f2)

    if [ "$FLAG_STATE" = "archived" ]; then
      # Unarchive the flag
      curl -s -o /dev/null -X POST "${API_BASE}/api/v2/feature-flags/${FLAG_ID}/unarchive" \
        -H "Accept: application/json" \
        -H "DD-API-KEY: ${DD_API_KEY}" \
        -H "DD-APPLICATION-KEY: ${DD_APP_KEY}"
      ok "${KEY} (unarchived)"
    else
      ok "${KEY} (already exists)"
    fi
    return
  fi

  local HTTP_CODE
  HTTP_CODE=$(curl -s -o /dev/null -w "%{http_code}" \
    -X POST "${API_BASE}/api/v2/feature-flags" \
    -H "Accept: application/json" \
    -H "Content-Type: application/json" \
    -H "DD-API-KEY: ${DD_API_KEY}" \
    -H "DD-APPLICATION-KEY: ${DD_APP_KEY}" \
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
    }")

  if [ "$HTTP_CODE" = "201" ] || [ "$HTTP_CODE" = "200" ]; then
    ok "${KEY} (created)"
  else
    warn "${KEY} (HTTP ${HTTP_CODE} - Datadog UI에서 수동 생성 필요)"
    warn "  → Software Delivery > Feature Flags > New Flag"
    warn "  → Key: ${KEY}, Type: ${TYPE}"
  fi
}

BOOL_VARIANTS='[{"key":"enabled","name":"Enabled","value":"true"},{"key":"disabled","name":"Disabled","value":"false"}]'
INT_VARIANTS='[{"key":"pct-0","name":"0%","value":"0"},{"key":"pct-10","name":"10%","value":"10"},{"key":"pct-50","name":"50%","value":"50"},{"key":"pct-100","name":"100%","value":"100"}]'

create_flag "feature-payment-v2"     "Feature Payment V2" "S1: Emergency Kill Switch - V2 결제 프로세서 활성화"  "BOOLEAN" "$BOOL_VARIANTS" "disabled"
create_flag "new-ui-rollout-percent" "UI Rollout Percent"  "S2: Progressive Rollout - 새 UI 단계적 배포"       "INTEGER" "$INT_VARIANTS"  "pct-0"
create_flag "premium-feature"        "Premium Feature"     "S3: User Targeting - VIP 사용자 프리미엄 기능"      "BOOLEAN" "$BOOL_VARIANTS" "disabled"
create_flag "enable-premium-banner"  "Premium Banner"      "S4: A/B Test - 프리미엄 배너 vs 기본 배너"         "BOOLEAN" "$BOOL_VARIANTS" "disabled"

# ── Step 3b: Environment queries 설정 (dd_env 매칭) ──
log "  Configuring environment queries..."

configure_env_queries() {
  local ENV_ID="$1" ENV_NAME="$2" QUERIES="$3"
  curl -s -o /dev/null -w "%{http_code}" -X PUT \
    "${API_BASE}/api/v2/feature-flags/environments/${ENV_ID}" \
    -H "Accept: application/json" \
    -H "Content-Type: application/json" \
    -H "DD-API-KEY: ${DD_API_KEY}" \
    -H "DD-APPLICATION-KEY: ${DD_APP_KEY}" \
    -d "{\"data\":{\"type\":\"environments\",\"id\":\"${ENV_ID}\",\"attributes\":{\"name\":\"${ENV_NAME}\",\"queries\":${QUERIES}}}}"
}

# 환경 목록 조회하여 ID 추출
ENVS_JSON=$(curl -s "${API_BASE}/api/v2/feature-flags/environments" \
  -H "Accept: application/json" \
  -H "DD-API-KEY: ${DD_API_KEY}" -H "DD-APPLICATION-KEY: ${DD_APP_KEY}")

DEV_ENV_ID=$(echo "$ENVS_JSON" | python3 -c "
import sys,json
for e in json.load(sys.stdin).get('data',[]):
    if e['attributes']['name']=='Development': print(e['id']); break
" 2>/dev/null)

PROD_ENV_ID=$(echo "$ENVS_JSON" | python3 -c "
import sys,json
for e in json.load(sys.stdin).get('data',[]):
    if e['attributes']['name']=='Production': print(e['id']); break
" 2>/dev/null)

STAGING_ENV_ID=$(echo "$ENVS_JSON" | python3 -c "
import sys,json
for e in json.load(sys.stdin).get('data',[]):
    if e['attributes']['name']=='Staging': print(e['id']); break
" 2>/dev/null)

if [ -n "$DEV_ENV_ID" ]; then
  configure_env_queries "$DEV_ENV_ID" "Development" '["demo","dev","development","local"]'
  ok "Development env: demo, dev, development, local"
fi
if [ -n "$PROD_ENV_ID" ]; then
  configure_env_queries "$PROD_ENV_ID" "Production" '["prod","production"]'
  ok "Production env: prod, production"
fi
if [ -n "$STAGING_ENV_ID" ]; then
  configure_env_queries "$STAGING_ENV_ID" "Staging" '["stage","staging"]'
  ok "Staging env: stage, staging"
fi

# ── Step 3c: Feature Flag 초기화 (Development 환경을 disable하여 초기 상태 보장) ──
if [ -n "$DEV_ENV_ID" ]; then
  log "  Initializing feature flags on Development..."

  init_boolean_flag() {
    local KEY="$1"
    local FLAG_ID
    FLAG_ID=$(curl -s "${API_BASE}/api/v2/feature-flags?key=${KEY}" \
      -H "Accept: application/json" \
      -H "DD-API-KEY: ${DD_API_KEY}" -H "DD-APPLICATION-KEY: ${DD_APP_KEY}" \
      | python3 -c "
import sys, json
for f in json.load(sys.stdin).get('data', []):
    if f.get('attributes', {}).get('key') == '${KEY}':
        print(f['id']); break
" 2>/dev/null)

    if [ -z "$FLAG_ID" ]; then
      warn "  ${KEY}: not found"
      return
    fi

    # 단순히 disable만 수행 — allocation 없이
    curl -s -o /dev/null -X POST \
      "${API_BASE}/api/v2/feature-flags/${FLAG_ID}/environments/${DEV_ENV_ID}/disable" \
      -H "Accept: application/json" \
      -H "DD-API-KEY: ${DD_API_KEY}" -H "DD-APPLICATION-KEY: ${DD_APP_KEY}" 2>/dev/null || true

    ok "  ${KEY} → DISABLED"
  }

  init_integer_flag() {
    local KEY="$1" DEFAULT_VARIANT="$2"
    local FLAG_INFO
    FLAG_INFO=$(curl -s "${API_BASE}/api/v2/feature-flags?key=${KEY}" \
      -H "Accept: application/json" \
      -H "DD-API-KEY: ${DD_API_KEY}" -H "DD-APPLICATION-KEY: ${DD_APP_KEY}" \
      | python3 -c "
import sys, json, uuid
for f in json.load(sys.stdin).get('data', []):
    a = f.get('attributes', {})
    if a.get('key') == '${KEY}':
        fid = f['id']
        variants = a.get('variants', [])
        weights = []
        for v in variants:
            w = 100.0 if v['key'] == '${DEFAULT_VARIANT}' else 0.0
            weights.append('{\"variant_id\":\"' + v['id'] + '\",\"value\":' + str(w) + '}')
        alloc_key = 'init-' + str(uuid.uuid4())[:8]
        print(fid + '|[' + ','.join(weights) + ']|' + alloc_key)
        break
" 2>/dev/null)

    local FLAG_ID WEIGHTS ALLOC_KEY
    FLAG_ID=$(echo "$FLAG_INFO" | cut -d'|' -f1)
    WEIGHTS=$(echo "$FLAG_INFO" | cut -d'|' -f2)
    ALLOC_KEY=$(echo "$FLAG_INFO" | cut -d'|' -f3)

    if [ -z "$FLAG_ID" ]; then
      warn "  ${KEY}: not found"
      return
    fi

    # Enable + allocation(default variant 100%)
    curl -s -o /dev/null -X POST \
      "${API_BASE}/api/v2/feature-flags/${FLAG_ID}/environments/${DEV_ENV_ID}/enable" \
      -H "Accept: application/json" \
      -H "DD-API-KEY: ${DD_API_KEY}" -H "DD-APPLICATION-KEY: ${DD_APP_KEY}" 2>/dev/null || true

    curl -s -o /dev/null -X PUT \
      "${API_BASE}/api/v2/feature-flags/${FLAG_ID}/environments/${DEV_ENV_ID}/allocations" \
      -H "Accept: application/json" \
      -H "Content-Type: application/json" \
      -H "DD-API-KEY: ${DD_API_KEY}" -H "DD-APPLICATION-KEY: ${DD_APP_KEY}" \
      -d "{\"data\":[{\"type\":\"allocations\",\"attributes\":{\"key\":\"${ALLOC_KEY}\",\"name\":\"Init\",\"type\":\"FEATURE_GATE\",\"targeting_rules\":[],\"variant_weights\":${WEIGHTS}}}]}" 2>/dev/null

    ok "  ${KEY} → ${DEFAULT_VARIANT}"
  }

  # Boolean flags: 단순 disable (allocation 건드리지 않음)
  init_boolean_flag "feature-payment-v2"
  init_boolean_flag "premium-feature"
  init_boolean_flag "enable-premium-banner"

  # Integer flag: enable + allocation(pct-0 = 100%)
  init_integer_flag "new-ui-rollout-percent" "pct-0"
fi

echo ""

# ══════════════════════════════════════════════════════════════
# Step 4: Update .env with provisioned values
# ══════════════════════════════════════════════════════════════
log "Step 4/5: Updating .env..."

# Remove old VITE_ values if they exist, then append new ones
TEMP_ENV=$(mktemp)
grep -v "^VITE_DD_APPLICATION_ID=" "$ENV_FILE" \
  | grep -v "^VITE_DD_CLIENT_TOKEN=" \
  | grep -v "^VITE_DD_SITE=" \
  | grep -v "^VITE_DD_ENV=" \
  > "$TEMP_ENV" || true
mv "$TEMP_ENV" "$ENV_FILE"

VITE_BLOCK="VITE_DD_APPLICATION_ID=${APP_ID}
VITE_DD_CLIENT_TOKEN=${CLIENT_TOKEN}
VITE_DD_SITE=${DD_SITE}
VITE_DD_ENV=demo"

echo "$VITE_BLOCK" >> "$ENV_FILE"

# Vite reads .env from frontend/ directory — write there too
FRONTEND_ENV="${SCRIPT_DIR}/frontend/.env"
echo "$VITE_BLOCK" > "$FRONTEND_ENV"

ok ".env updated (root + frontend/)"
echo ""

# ══════════════════════════════════════════════════════════════
# Step 5: Verify
# ══════════════════════════════════════════════════════════════
log "Step 5/5: Verifying setup..."

VERIFY=$(curl -s -X GET "${API_BASE}/api/v2/rum/applications" \
  -H "DD-API-KEY: ${DD_API_KEY}" \
  -H "DD-APPLICATION-KEY: ${DD_APP_KEY}" \
  | python3 -c "
import sys, json
data = json.load(sys.stdin).get('data', [])
for app in data:
    if app['attributes'].get('application_id') == '${APP_ID}':
        print('verified')
        break
" 2>/dev/null || echo "")

if [ "$VERIFY" = "verified" ]; then
  ok "RUM Application verified on Datadog"
else
  warn "Could not verify RUM Application (non-blocking)"
fi

echo ""
echo -e "${GREEN}═══════════════════════════════════════════════${NC}"
echo -e "${GREEN}  Setup Complete${NC}"
echo -e "${GREEN}═══════════════════════════════════════════════${NC}"
echo ""
echo "  RUM App Name:   ${APP_NAME}"
echo "  Application ID: ${APP_ID}"
echo "  Client Token:   ${CLIENT_TOKEN:0:10}..."
echo "  Datadog Site:   ${DD_SITE}"
echo ""
echo "  Feature Flags:"
echo "    S1: feature-payment-v2      (BOOLEAN)"
echo "    S2: new-ui-rollout-percent  (INTEGER)"
echo "    S3: premium-feature         (BOOLEAN)"
echo "    S4: enable-premium-banner   (BOOLEAN)"
echo ""
echo -e "  ${CYAN}Next steps:${NC}"
echo "    cd frontend && npm run dev"
echo ""
echo -e "  ${CYAN}Or run everything:${NC}"
echo "    docker-compose up"
echo ""
echo -e "${GREEN}═══════════════════════════════════════════════${NC}"
