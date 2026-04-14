import { chromium } from 'playwright';

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext();
const page = await context.newPage();

// 모든 precompute 요청/응답 캡처
page.on('request', (req) => {
  if (req.url().includes('precompute')) {
    const body = req.postData();
    if (body) {
      const parsed = JSON.parse(body);
      const tk = parsed?.data?.attributes?.subject?.targeting_key || '';
      console.log(`  → REQUEST precompute (targeting_key="${tk}")`);
    }
  }
});

page.on('response', async (res) => {
  if (res.url().includes('precompute')) {
    try {
      const body = await res.json();
      const flags = body?.data?.attributes?.flags || {};
      const keys = Object.keys(flags);
      if (keys.length === 0) {
        console.log(`  ← RESPONSE: 0 flags (all disabled)`);
      } else {
        for (const [k, v] of Object.entries(flags)) {
          console.log(`  ← RESPONSE: ${k} = ${v.variationValue} (${v.variationKey})`);
        }
      }
    } catch {}
  }
});

console.log('=== Load 1: Fresh page ===');
await page.goto('http://localhost:5180/scenario/1', { waitUntil: 'networkidle', timeout: 15000 });
await page.waitForTimeout(5000);

let badge = await page.locator('.badge-green, .badge-red').first().textContent().catch(() => '?');
console.log(`  UI badge: ${badge}`);

console.log('\n=== Load 2: Refresh ===');
await page.reload({ waitUntil: 'networkidle', timeout: 15000 });
await page.waitForTimeout(5000);

badge = await page.locator('.badge-green, .badge-red').first().textContent().catch(() => '?');
console.log(`  UI badge: ${badge}`);

console.log('\n=== Load 3: New context (clean) ===');
const page2 = await context.newPage();
page2.on('response', async (res) => {
  if (res.url().includes('precompute')) {
    try {
      const body = await res.json();
      const flags = body?.data?.attributes?.flags || {};
      const keys = Object.keys(flags);
      if (keys.length === 0) {
        console.log(`  ← NEW PAGE RESPONSE: 0 flags`);
      } else {
        for (const [k, v] of Object.entries(flags)) {
          console.log(`  ← NEW PAGE RESPONSE: ${k} = ${v.variationValue}`);
        }
      }
    } catch {}
  }
});
await page2.goto('http://localhost:5180/scenario/1', { waitUntil: 'networkidle', timeout: 15000 });
await page2.waitForTimeout(5000);
badge = await page2.locator('.badge-green, .badge-red').first().textContent().catch(() => '?');
console.log(`  UI badge: ${badge}`);

await browser.close();
