import { chromium } from 'playwright';

const BASE = 'http://localhost:5180';
const API = 'http://localhost:8080';
let sprint = 0;
let allPass = true;

function log(msg) { console.log(msg); }
function check(name, ok) {
  const icon = ok ? '✅' : '❌';
  if (!ok) allPass = false;
  console.log(`    ${icon} ${name}`);
}

async function getDatadogStatus(key) {
  const res = await fetch(`${API}/api/v1/flags`);
  const data = await res.json();
  const flags = data.data || [];
  for (const f of flags) {
    const a = f.attributes;
    if (a.key === key) {
      const dev = (a.feature_flag_environments || []).find(e => e.environment_name === 'Development');
      return { status: dev?.status, flagId: f.id };
    }
  }
  return { status: 'NOT_FOUND' };
}

async function enableFlag(key) {
  const res = await fetch(`${API}/api/v1/flags/${key}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ variant_key: 'enabled' }),
  });
  return res.json();
}

async function disableFlag(key) {
  const res = await fetch(`${API}/api/v1/flags/${key}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ variant_key: 'disabled' }),
  });
  return res.json();
}

async function setRollout(variant) {
  const res = await fetch(`${API}/api/v1/flags/new-ui-rollout-percent`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ variant_key: variant }),
  });
  return res.json();
}

async function getPrecomputeValue(page, key) {
  // context 갱신으로 fresh fetch 강제
  await page.evaluate(() => {
    return window.__refreshFlags?.() || Promise.resolve();
  }).catch(() => {});
  await page.waitForTimeout(2000);

  const result = await page.evaluate(async (flagKey) => {
    const res = await fetch('https://preview.ff-cdn.datadoghq.com/precompute-assignments?dd_env=demo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/vnd.api+json' },
    }).catch(() => null);
    return null; // can't call from page context
  }, key).catch(() => null);

  return result;
}

const browser = await chromium.launch({ headless: true });

// ═══════════════════════════════════════════
// Sprint 0: 초기화 (모든 flag reset)
// ═══════════════════════════════════════════
log(`\n${'═'.repeat(50)}`);
log('Sprint 0: 전체 Flag 초기화');
log('═'.repeat(50));

await disableFlag('feature-payment-v2');
await disableFlag('premium-feature');
await disableFlag('enable-premium-banner');
await setRollout('pct-0');
await new Promise(r => setTimeout(r, 3000));

for (const key of ['feature-payment-v2', 'premium-feature', 'enable-premium-banner']) {
  const s = await getDatadogStatus(key);
  check(`${key}: ${s.status}`, s.status === 'DISABLED');
}
{
  const s = await getDatadogStatus('new-ui-rollout-percent');
  check(`new-ui-rollout-percent: ${s.status}`, s.status === 'ENABLED');
}

// ═══════════════════════════════════════════
// Sprint 1: S1 Kill Switch
// ═══════════════════════════════════════════
log(`\n${'═'.repeat(50)}`);
log(`Sprint ${++sprint}: S1 Kill Switch - feature-payment-v2`);
log('═'.repeat(50));

// 1a: 초기 상태 확인 (Datadog에서 DISABLED여야 함)
log('  [1a] 초기 상태');
let dd = await getDatadogStatus('feature-payment-v2');
check(`Datadog: ${dd.status}`, dd.status === 'DISABLED');

// 1b: Enable 후 Datadog에서 ENABLED 확인
log('  [1b] Enable');
await enableFlag('feature-payment-v2');
await new Promise(r => setTimeout(r, 2000));
dd = await getDatadogStatus('feature-payment-v2');
check(`Datadog: ${dd.status}`, dd.status === 'ENABLED');

// 1c: UI에서 ENABLED 확인 (새 브라우저)
log('  [1c] UI 확인');
let ctx = await browser.newContext();
let page = await ctx.newPage();
let precomputeFlags = {};
page.on('response', async (res) => {
  if (res.url().includes('precompute-assignments')) {
    try {
      const body = await res.json();
      const flags = body?.data?.attributes?.flags || {};
      for (const [k, v] of Object.entries(flags)) precomputeFlags[k] = v.variationValue;
    } catch {}
  }
});
await page.goto(`${BASE}/scenario/1`, { waitUntil: 'networkidle', timeout: 15000 });
await page.waitForTimeout(4000);
let badge = await page.locator('.badge-green, .badge-red').first().textContent().catch(() => '?');
check(`Precompute: feature-payment-v2=${precomputeFlags['feature-payment-v2']}`, precomputeFlags['feature-payment-v2'] === true);
check(`UI badge: ${badge}`, badge === 'ENABLED');
await ctx.close();

// 1d: 결제 테스트 (V2, amount>900 → 에러)
log('  [1d] V2 결제 에러 테스트');
const payRes = await fetch(`${API}/api/v1/payment/execute`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ userId: 'test', amount: 1000, useV2: true }),
});
check(`V2 $1000: HTTP ${payRes.status} (500=에러)`, payRes.status === 500);

// 1e: Kill Switch (disable) 후 Datadog DISABLED 확인
log('  [1e] Kill Switch');
await disableFlag('feature-payment-v2');
await new Promise(r => setTimeout(r, 2000));
dd = await getDatadogStatus('feature-payment-v2');
check(`Datadog: ${dd.status}`, dd.status === 'DISABLED');

// 1f: UI에서 DISABLED 확인
log('  [1f] UI 확인');
precomputeFlags = {};
ctx = await browser.newContext();
page = await ctx.newPage();
page.on('response', async (res) => {
  if (res.url().includes('precompute-assignments')) {
    try {
      const body = await res.json();
      const flags = body?.data?.attributes?.flags || {};
      for (const [k, v] of Object.entries(flags)) precomputeFlags[k] = v.variationValue;
    } catch {}
  }
});
await page.goto(`${BASE}/scenario/1`, { waitUntil: 'networkidle', timeout: 15000 });
await page.waitForTimeout(4000);
badge = await page.locator('.badge-green, .badge-red').first().textContent().catch(() => '?');
check(`Precompute: feature-payment-v2=${precomputeFlags['feature-payment-v2'] ?? 'NOT PRESENT'}`, precomputeFlags['feature-payment-v2'] === undefined);
check(`UI badge: ${badge}`, badge === 'DISABLED');

// 1g: Legacy 결제 성공
log('  [1g] Legacy 결제 성공 테스트');
const legacyRes = await fetch(`${API}/api/v1/payment/execute`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ userId: 'test', amount: 1000, useV2: false }),
});
const legacyBody = await legacyRes.json();
check(`Legacy $1000: ${legacyBody.status}`, legacyBody.status === 'success');
await ctx.close();

// ═══════════════════════════════════════════
// Sprint 2: S2 Progressive Rollout
// ═══════════════════════════════════════════
log(`\n${'═'.repeat(50)}`);
log(`Sprint ${++sprint}: S2 Progressive Rollout - new-ui-rollout-percent`);
log('═'.repeat(50));

for (const [variant, expected] of [['pct-10', 10], ['pct-50', 50], ['pct-100', 100], ['pct-0', 0]]) {
  log(`  [${variant}]`);
  await setRollout(variant);
  await new Promise(r => setTimeout(r, 2000));

  precomputeFlags = {};
  ctx = await browser.newContext();
  page = await ctx.newPage();
  page.on('response', async (res) => {
    if (res.url().includes('precompute-assignments')) {
      try {
        const body = await res.json();
        const flags = body?.data?.attributes?.flags || {};
        for (const [k, v] of Object.entries(flags)) precomputeFlags[k] = v.variationValue;
      } catch {}
    }
  });
  await page.goto(`${BASE}/scenario/2`, { waitUntil: 'networkidle', timeout: 15000 });
  await page.waitForTimeout(3000);
  const val = precomputeFlags['new-ui-rollout-percent'];
  check(`Precompute: ${val} (expected ${expected})`, val === expected);
  await ctx.close();
}

// ═══════════════════════════════════════════
// Sprint 3: S3 User Targeting
// ═══════════════════════════════════════════
log(`\n${'═'.repeat(50)}`);
log(`Sprint ${++sprint}: S3 User Targeting - premium-feature`);
log('═'.repeat(50));

// 3a: Enable
log('  [3a] Enable premium-feature');
await enableFlag('premium-feature');
await new Promise(r => setTimeout(r, 2000));
dd = await getDatadogStatus('premium-feature');
check(`Datadog: ${dd.status}`, dd.status === 'ENABLED');

// 3b: VIP → Premium Dashboard
log('  [3b] VIP → Premium Dashboard');
ctx = await browser.newContext();
page = await ctx.newPage();
await page.goto(`${BASE}/scenario/3`, { waitUntil: 'networkidle', timeout: 15000 });
await page.waitForTimeout(2000);
await page.locator('button:has-text("user-vip")').click();
await page.waitForTimeout(3000);
let premium = await page.locator('text=Premium Dashboard').count();
check(`Premium Dashboard visible: ${premium > 0}`, premium > 0);

// 3c: Free → Standard Dashboard
log('  [3c] Free → Standard Dashboard');
await page.locator('button:has-text("user-001")').click();
await page.waitForTimeout(3000);
let standard = await page.locator('text=Standard Dashboard').count();
let upgrade = await page.locator('text=Upgrade to VIP').count();
check(`Standard Dashboard: ${standard > 0}`, standard > 0);
check(`Upgrade to VIP: ${upgrade > 0}`, upgrade > 0);
await ctx.close();

// 3d: Disable → VIP도 Standard
log('  [3d] Disable → VIP도 Standard');
await disableFlag('premium-feature');
await new Promise(r => setTimeout(r, 2000));
ctx = await browser.newContext();
page = await ctx.newPage();
await page.goto(`${BASE}/scenario/3`, { waitUntil: 'networkidle', timeout: 15000 });
await page.waitForTimeout(2000);
await page.locator('button:has-text("user-vip")').click();
await page.waitForTimeout(3000);
premium = await page.locator('text=Premium Dashboard').count();
standard = await page.locator('text=Standard Dashboard').count();
check(`VIP도 Standard: premium=${premium}, standard=${standard}`, premium === 0 && standard > 0);
await ctx.close();

// ═══════════════════════════════════════════
// Sprint 4: S4 A/B Banner
// ═══════════════════════════════════════════
log(`\n${'═'.repeat(50)}`);
log(`Sprint ${++sprint}: S4 A/B Banner - enable-premium-banner`);
log('═'.repeat(50));

// 4a: Enable → Premium Banner
log('  [4a] Enable → Premium Banner');
await enableFlag('enable-premium-banner');
await new Promise(r => setTimeout(r, 2000));

precomputeFlags = {};
ctx = await browser.newContext();
page = await ctx.newPage();
page.on('response', async (res) => {
  if (res.url().includes('precompute-assignments')) {
    try {
      const body = await res.json();
      const flags = body?.data?.attributes?.flags || {};
      for (const [k, v] of Object.entries(flags)) precomputeFlags[k] = v.variationValue;
    } catch {}
  }
});
await page.goto(`${BASE}/scenario/4`, { waitUntil: 'networkidle', timeout: 15000 });
await page.waitForTimeout(4000);
let premBanner = await page.locator('text=20% OFF').count();
check(`Precompute: enable-premium-banner=${precomputeFlags['enable-premium-banner']}`, precomputeFlags['enable-premium-banner'] === true);
check(`Premium Banner visible: ${premBanner > 0}`, premBanner > 0);
await ctx.close();

// 4b: Disable → Standard Banner
log('  [4b] Disable → Standard Banner');
await disableFlag('enable-premium-banner');
await new Promise(r => setTimeout(r, 2000));

precomputeFlags = {};
ctx = await browser.newContext();
page = await ctx.newPage();
page.on('response', async (res) => {
  if (res.url().includes('precompute-assignments')) {
    try {
      const body = await res.json();
      const flags = body?.data?.attributes?.flags || {};
      for (const [k, v] of Object.entries(flags)) precomputeFlags[k] = v.variationValue;
    } catch {}
  }
});
await page.goto(`${BASE}/scenario/4`, { waitUntil: 'networkidle', timeout: 15000 });
await page.waitForTimeout(4000);
let stdBanner = await page.locator('text=5% OFF').count();
check(`Precompute: enable-premium-banner=${precomputeFlags['enable-premium-banner'] ?? 'NOT PRESENT'}`, precomputeFlags['enable-premium-banner'] === undefined);
check(`Standard Banner visible: ${stdBanner > 0}`, stdBanner > 0);
await ctx.close();

// ═══════════════════════════════════════════
// Sprint 5: 전체 초기화 후 재검증
// ═══════════════════════════════════════════
log(`\n${'═'.repeat(50)}`);
log(`Sprint ${++sprint}: 초기화 후 재검증`);
log('═'.repeat(50));

// 모든 flag disable
await disableFlag('feature-payment-v2');
await disableFlag('premium-feature');
await disableFlag('enable-premium-banner');
await setRollout('pct-0');
await new Promise(r => setTimeout(r, 3000));

for (const key of ['feature-payment-v2', 'premium-feature', 'enable-premium-banner']) {
  dd = await getDatadogStatus(key);
  check(`${key}: Datadog ${dd.status}`, dd.status === 'DISABLED');
}
dd = await getDatadogStatus('new-ui-rollout-percent');
check(`new-ui-rollout-percent: Datadog ${dd.status}`, dd.status === 'ENABLED');

// 새 브라우저에서 S1 확인
ctx = await browser.newContext();
page = await ctx.newPage();
await page.goto(`${BASE}/scenario/1`, { waitUntil: 'networkidle', timeout: 15000 });
await page.waitForTimeout(4000);
badge = await page.locator('.badge-green, .badge-red').first().textContent().catch(() => '?');
check(`S1 UI after reset: ${badge}`, badge === 'DISABLED');
await ctx.close();

await browser.close();

// ═══════════════════════════════════════════
log(`\n${'═'.repeat(50)}`);
log(`  RESULT: ${allPass ? '🎉 ALL 5 SPRINTS PASSED' : '⚠️  SOME FAILED'}`);
log('═'.repeat(50));

process.exit(allPass ? 0 : 1);
