import { chromium } from 'playwright';

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage();
let allPass = true;

function check(name, ok) {
  const icon = ok ? '✅' : '❌';
  if (!ok) allPass = false;
  console.log(`  ${icon} ${name}`);
}

// Step 1: 클린업 전 상태 확인
console.log('=== 1. 클린업 전 상태 ===');
await page.goto('http://localhost:5180/', { waitUntil: 'networkidle', timeout: 15000 });
await page.waitForTimeout(3000);

const beforeBadge = await page.locator('text=Datadog Connected').or(page.locator('text=Not Connected')).first().textContent().catch(() => '?');
console.log(`  Status badge: "${beforeBadge}"`);
check('클린업 전: Connected', beforeBadge === 'Datadog Connected');

// Step 2: 클린업 실행
console.log('\n=== 2. 클린업 실행 ===');
const statusBefore = await page.evaluate(async () => {
  const res = await fetch('/api/v1/flags/status');
  return res.json();
});
console.log(`  Before: flags=${statusBefore.flagCount}, rumApps=${statusBefore.rumAppCount}, connected=${statusBefore.connected}`);

// 클린업 API 직접 호출
const cleanupResult = await page.evaluate(async () => {
  const res = await fetch('/api/v1/cleanup', { method: 'POST' });
  return res.json();
});
console.log(`  Cleanup: ${cleanupResult.message || cleanupResult.error}`);

// Step 3: 클린업 후 상태 확인 (3초 대기 후)
console.log('\n=== 3. 클린업 후 상태 ===');
await page.waitForTimeout(4000);

const statusAfter = await page.evaluate(async () => {
  const res = await fetch('/api/v1/flags/status');
  return res.json();
});
console.log(`  After: flags=${statusAfter.flagCount}, rumApps=${statusAfter.rumAppCount}, connected=${statusAfter.connected}`);
check('클린업 후: flags=0', statusAfter.flagCount === 0);
check('클린업 후: rumApps=0', statusAfter.rumAppCount === 0);
check('클린업 후: connected=false', statusAfter.connected === false);

// Step 4: UI에서 상태 반영 확인
await page.reload({ waitUntil: 'networkidle', timeout: 15000 });
await page.waitForTimeout(4000);

const afterBadge = await page.locator('text=Datadog Connected').or(page.locator('text=Not Connected')).first().textContent().catch(() => '?');
console.log(`\n  UI badge after cleanup: "${afterBadge}"`);
check('UI: Not Connected 표시', afterBadge === 'Not Connected');

const deletedText = await page.locator('text=삭제됨').count();
check('UI: "삭제됨" 텍스트 표시', deletedText > 0);

console.log('\n═══════════════════════════════════════════');
console.log(allPass ? '  🎉 ALL PASSED' : '  ⚠️  SOME FAILED');
console.log('═══════════════════════════════════════════');

await browser.close();
process.exit(allPass ? 0 : 1);
