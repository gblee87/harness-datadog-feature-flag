import { chromium } from 'playwright';

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage();
let allPass = true;

function check(name, ok) {
  const icon = ok ? '✅' : '❌';
  if (!ok) allPass = false;
  console.log(`  ${icon} ${name}`);
}

// Backend에서 실제 flag 상태 확인
console.log('=== 1. Backend flag 상태 ===');
const backendFlags = await (await fetch('http://localhost:8080/api/v1/flags')).json();
const flagData = backendFlags.data || [];
for (const f of flagData) {
  const a = f.attributes;
  const envDev = (a.feature_flag_environments || []).find(e => e.environment_name === 'Development');
  console.log(`  ${a.key}: status=${envDev?.status}, default_variant=${envDev?.default_variant_id?.substring(0,8)}`);
}

// precompute-assignments에서 flag 값 확인
console.log('\n=== 2. Precompute flag 값 (브라우저) ===');
const flagValues = {};
page.on('response', async (res) => {
  if (res.url().includes('precompute-assignments')) {
    try {
      const body = await res.json();
      const flags = body?.data?.attributes?.flags || {};
      for (const [k, v] of Object.entries(flags)) {
        flagValues[k] = v.variationValue;
        console.log(`  ${k}: ${v.variationValue} (${v.variationKey})`);
      }
    } catch {}
  }
});

await page.goto('http://localhost:5180/', { waitUntil: 'networkidle', timeout: 15000 });
await page.waitForTimeout(3000);

// S1 페이지에서 UI 상태 확인
console.log('\n=== 3. S1 페이지 UI 상태 ===');
await page.goto('http://localhost:5180/scenario/1', { waitUntil: 'networkidle', timeout: 15000 });
await page.waitForTimeout(3000);

const badge = await page.locator('.badge-green, .badge-red').first().textContent().catch(() => '?');
console.log(`  Flag Status badge: "${badge}"`);
check('S1 초기 상태: DISABLED', badge === 'DISABLED');

// S2 페이지
console.log('\n=== 4. S2 페이지 rollout 값 ===');
await page.goto('http://localhost:5180/scenario/2', { waitUntil: 'networkidle', timeout: 15000 });
await page.waitForTimeout(2000);
const rollout = await page.locator('.badge-blue').first().textContent().catch(() => '?');
console.log(`  Rollout: "${rollout}"`);
check('S2 초기 상태: 0%', rollout === '0%');

// S3 페이지
console.log('\n=== 5. S3 Premium flag ===');
await page.goto('http://localhost:5180/scenario/3', { waitUntil: 'networkidle', timeout: 15000 });
await page.waitForTimeout(2000);
// Premium flag가 disabled이면 user-vip을 클릭해도 Standard Dashboard
const vipBtn = page.locator('button:has-text("user-vip")');
if (await vipBtn.count() > 0) {
  await vipBtn.click();
  await page.waitForTimeout(2000);
  const premiumDash = await page.locator('text=Premium Dashboard').count();
  const standardDash = await page.locator('text=Standard Dashboard').count();
  console.log(`  Premium Dashboard: ${premiumDash}, Standard Dashboard: ${standardDash}`);
  check('S3 초기 상태: flag OFF → VIP도 Standard', standardDash > 0 && premiumDash === 0);
}

// 종합
console.log('\n=== 6. Precompute에서 받은 flag 값 ===');
const expectedDisabled = ['feature-payment-v2', 'premium-feature', 'enable-premium-banner'];
for (const key of expectedDisabled) {
  const val = flagValues[key];
  if (val === undefined) {
    console.log(`  ${key}: NOT PRESENT (환경 disabled → 정상)`);
    check(`${key} not active`, true);
  } else {
    console.log(`  ${key}: ${val}`);
    check(`${key} should be false/not-present`, val === false);
  }
}

console.log('\n═══════════════════════════════════════════');
console.log(allPass ? '  🎉 ALL INIT STATE CHECKS PASSED' : '  ⚠️  SOME FAILED');
console.log('═══════════════════════════════════════════');

await browser.close();
process.exit(allPass ? 0 : 1);
