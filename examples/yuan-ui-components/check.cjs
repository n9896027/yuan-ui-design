const assert = require('node:assert/strict');
const { mkdir } = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const root = __dirname;
const output = path.resolve(process.argv[2] || path.join(process.cwd(), 'output/playwright/yuan-ui-components'));
const url = pathToFileURL(path.join(root, 'index.html')).href;

async function check(context, name, expectedWidth) {
  const page = await context.newPage();
  const errors = [];
  const requests = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => requests.push(request.url()));
  await page.goto(url);
  await page.screenshot({ path: path.join(output, name + '.png'), fullPage: true });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), expectedWidth, name + ' horizontal overflow');
  assert.equal(await page.locator('yuan-scroll-steps').count(), 1, name + ' scroll component');
  assert.equal(await page.locator('yuan-cta').count(), 1, name + ' CTA component');
  assert.equal(await page.locator('yuan-shader-surface').count(), 1, name + ' shader component');
  assert.equal(await page.evaluate(() => Object.keys(window.YuanUI || {}).length), 4, name + ' public constructors');
  await page.locator('#读数').scrollIntoViewIfNeeded();
  await page.locator('[data-yuan-step-link="读数"][aria-current="step"]').waitFor();
  assert.equal(await page.locator('[data-yuan-step-link="读数"][aria-current="step"]').count(), 1, name + ' active step');
  await page.locator('yuan-cta button').click();
  await page.locator('yuan-cta[data-state="success"]').waitFor();
  assert.match(await page.locator('[data-yuan-cta-status]').innerText(), /已加入复核队列/);
  assert.deepEqual(errors, []);
  assert.deepEqual(requests.filter(request => /^https?:/i.test(request)), [], name + ' external request');
  return page;
}

async function main() {
  await mkdir(output, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  try {
    const desktop = await browser.newContext({ offline: true, viewport: { width: 1280, height: 800 }, reducedMotion: 'no-preference' });
    try {
      const page = await check(desktop, 'desktop', 1280);
      const shader = page.locator('yuan-shader-surface');
      assert.ok(['webgl', 'fallback'].includes(await shader.getAttribute('data-state')), 'shader state missing');
      await shader.scrollIntoViewIfNeeded();
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.locator('yuan-shader-surface[data-state="fallback"][data-paused="true"]').waitFor();
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      await shader.evaluate(element => { element.setAttribute('data-force-fallback', ''); element.start(); });
      await shader.evaluate(element => { element.sync(); document.dispatchEvent(new Event('visibilitychange')); });
      assert.equal(await shader.getAttribute('data-state'), 'fallback', 'forced shader fallback');
      assert.equal(await shader.getAttribute('data-paused'), 'true');
      const cta = page.locator('yuan-cta');
      await cta.evaluate(element => {
        element.addEventListener('yuan-cta-request', () => element.setState('error', '保存失败'), { once: true });
        element.querySelector('button').click();
      });
      await page.waitForTimeout(200); // The demo timer must never overwrite a failure receipt.
      assert.equal(await cta.getAttribute('data-state'), 'error');
      assert.equal(await cta.locator('[data-yuan-cta-status]').innerText(), '保存失败');
    } finally {
      await desktop.close();
    }

    const mobile = await browser.newContext({ offline: true, isMobile: true, hasTouch: true, viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
    try {
      const page = await check(mobile, 'mobile-reduced-motion', 390);
      assert.equal(await page.locator('yuan-shader-surface').getAttribute('data-state'), 'fallback', 'reduced motion fallback');
      assert.equal(await page.locator('html').evaluate(element => getComputedStyle(element).scrollBehavior), 'auto', 'reduced motion scroll');
    } finally {
      await mobile.close();
    }

    const forcedColors = await browser.newContext({ offline: true, viewport: { width: 1280, height: 800 }, forcedColors: 'active' });
    try {
      const page = await forcedColors.newPage();
      await page.goto(url);
      assert.equal(await page.locator('.yuan-cta').count(), 1, 'forced colors CTA elements');
      assert.ok(await page.locator('yuan-cta button').evaluate(element => getComputedStyle(element).outlineStyle !== 'none' || getComputedStyle(element).borderStyle !== 'none'));
    } finally {
      await forcedColors.close();
    }
  } finally {
    await browser.close();
  }
  console.log('PASS yuan-ui-components');
}

main().catch(error => {
  console.error(error.stack || error);
  process.exitCode = 1;
});
