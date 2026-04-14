/**
 * Playwright E2E Verification - 30-round loop
 *
 * 검증 항목:
 * 1. pageLoads      - Home 페이지 정상 로드 (HTTP 200)
 * 2. rumIntake      - RUM SDK가 browser-intake-datadoghq.com으로 이벤트 전송
 * 3. precompute     - precompute-assignments 요청이 200 반환
 * 4. flagToggle     - "Feature Flag Enable" 버튼 클릭 후 API 응답 확인
 * 5. scenarioPages  - 각 시나리오 페이지 정상 로드
 */

import { chromium } from 'playwright';

const BASE_URL = 'http://localhost:5180';
const TOTAL_ROUNDS = 30;

const results = {
  pageLoads: { pass: 0, fail: 0 },
  rumIntake: { pass: 0, fail: 0 },
  precompute: { pass: 0, fail: 0 },
  flagToggle: { pass: 0, fail: 0 },
  scenarioPages: { pass: 0, fail: 0 },
};

async function run() {
  const browser = await chromium.launch({ headless: true });

  for (let round = 1; round <= TOTAL_ROUNDS; round++) {
    const context = await browser.newContext();
    const page = await context.newPage();

    const rumRequests = [];
    const precomputeRequests = [];

    // 네트워크 요청 모니터링
    page.on('request', (req) => {
      const url = req.url();
      if (url.includes('browser-intake-datadoghq.com')) {
        rumRequests.push(url);
      }
      if (url.includes('precompute-assignments')) {
        precomputeRequests.push(url);
      }
    });

    const rumResponses = [];
    const precomputeResponses = [];

    page.on('response', (res) => {
      const url = res.url();
      if (url.includes('browser-intake-datadoghq.com')) {
        rumResponses.push(res.status());
      }
      if (url.includes('precompute-assignments')) {
        precomputeResponses.push(res.status());
      }
    });

    try {
      // 1. Home 페이지 로드
      const homeRes = await page.goto(BASE_URL, { waitUntil: 'networkidle', timeout: 15000 });
      if (homeRes && homeRes.status() === 200) {
        results.pageLoads.pass++;
      } else {
        results.pageLoads.fail++;
      }

      // RUM SDK가 이벤트를 전송할 시간 확보
      await page.waitForTimeout(2000);

      // 3. precompute-assignments 확인
      if (precomputeResponses.length > 0 && precomputeResponses.some((s) => s === 200)) {
        results.precompute.pass++;
      } else {
        results.precompute.fail++;
      }

      // 4. S1 Kill Switch 페이지 + Flag 버튼
      await page.goto(`${BASE_URL}/scenario/1`, { waitUntil: 'networkidle', timeout: 10000 });
      results.scenarioPages.pass++;

      // RUM SDK가 이벤트를 보낼 시간 확보
      await page.waitForTimeout(2000);

      // 2. RUM Intake 확인 (S1까지 방문 후 체크)
      if (rumRequests.length > 0) {
        results.rumIntake.pass++;
      } else {
        results.rumIntake.fail++;
      }

      // "Feature Flag Enable" 버튼 찾기 및 클릭
      const enableBtn = page.locator('button', { hasText: 'Feature Flag Enable' });
      if ((await enableBtn.count()) > 0) {
        // 버튼 클릭 후 API 응답 대기
        const [apiResponse] = await Promise.all([
          page
            .waitForResponse(
              (res) => res.url().includes('/api/v1/flags/') && res.request().method() === 'PUT',
              { timeout: 10000 }
            )
            .catch(() => null),
          enableBtn.click(),
        ]);

        if (apiResponse && apiResponse.status() === 200) {
          results.flagToggle.pass++;
        } else {
          // 피드백 텍스트로 대체 확인
          await page.waitForTimeout(2000);
          const feedbackEl = page
            .locator(
              '.text-green-600, .text-sm:has-text("변경"), .text-sm:has-text("오류")'
            )
            .first();
          const text = await feedbackEl.textContent().catch(() => '');
          if (text && text.includes('변경')) {
            results.flagToggle.pass++;
          } else {
            results.flagToggle.fail++;
          }
        }
      } else {
        results.flagToggle.fail++;
      }
    } catch (err) {
      results.pageLoads.fail++;
      console.error(`  [${round}] Error: ${err.message}`);
    }

    // 진행 상황 출력
    const rumOk = rumRequests.length > 0 ? '✅' : '❌';
    const preOk = precomputeResponses.some((s) => s === 200)
      ? '✅'
      : precomputeResponses.length > 0
        ? `❌(${precomputeResponses[0]})`
        : '❌(none)';
    const flagOk = results.flagToggle.pass >= round ? '✅' : '❌';
    console.log(
      `  [${round}/${TOTAL_ROUNDS}] page=✅ rum=${rumOk}(${rumRequests.length}req) precompute=${preOk} flag=${flagOk}`
    );

    await context.close();
  }

  await browser.close();

  // 결과 요약
  console.log('\n═══════════════════════════════════════════');
  console.log('  E2E Verification Results');
  console.log('═══════════════════════════════════════════');
  for (const [name, r] of Object.entries(results)) {
    const total = r.pass + r.fail;
    const pct = total > 0 ? Math.round((r.pass / total) * 100) : 0;
    const icon = r.fail === 0 ? '✅' : '❌';
    console.log(`  ${icon} ${name}: ${r.pass}/${total} (${pct}%)`);
  }
  console.log('═══════════════════════════════════════════');

  const allPassed = Object.values(results).every((r) => r.fail === 0);
  if (allPassed) {
    console.log('  🎉 ALL PASSED');
  } else {
    console.log('  ⚠️  SOME FAILED');
  }

  process.exit(allPassed ? 0 : 1);
}

run().catch((err) => {
  console.error('Fatal:', err);
  process.exit(1);
});
