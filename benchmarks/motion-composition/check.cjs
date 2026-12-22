const assert = require('node:assert/strict');
const { mkdir } = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const root = __dirname;
if (!process.argv[2]) throw new Error('Usage: node check.cjs OUTPUT_DIRECTORY');
const output = path.resolve(process.argv[2]);

async function run() {
  await mkdir(output, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  const report = { desktop: { pass: false, issues: [] }, mobile: { pass: false, issues: [] }, reducedMotion: { pass: false, issues: [] } };
  try {
    const desktop = await browser.newContext({ offline: true, viewport: { width: 1280, height: 800 }, reducedMotion: 'no-preference' });
    try {
      const page = await desktop.newPage(); const errors = []; const requests = [];
      page.on('pageerror', e => errors.push(e.message)); page.on('request', r => requests.push(r.url()));
      await page.goto(pathToFileURL(path.join(root, 'index.html')).href); await page.screenshot({ path: path.join(output, 'desktop.png'), fullPage: true });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 1280, 'desktop horizontal overflow');
      for (const name of ['现场', '读数', '下一步']) {
        await page.locator('#' + name).scrollIntoViewIfNeeded();
        await page.waitForTimeout(80);
        assert.equal(await page.locator('.rail a[aria-current="true"]').getAttribute('data-step'), name, name + ' progress state');
      }
      await page.locator('#review').focus(); await page.keyboard.press('Enter');
      assert.match(await page.locator('#result').innerText(), /已加入复核队列/); assert.deepEqual(errors, []);
      assert.deepEqual(requests.filter(url => /^https?:/i.test(url)), [], 'offline page made an external request');
      report.desktop.pass = true;
    } catch (error) { report.desktop.issues.push(error instanceof Error ? error.message : String(error)); } finally { await desktop.close(); }

    const mobile = await browser.newContext({ offline: true, isMobile: true, hasTouch: true, viewport: { width: 390, height: 844 } });
    try {
      const page = await mobile.newPage(); await page.goto(pathToFileURL(path.join(root, 'index.html')).href); await page.screenshot({ path: path.join(output, 'mobile.png'), fullPage: true });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390, 'mobile horizontal overflow');
      await page.locator('#review').scrollIntoViewIfNeeded(); await page.locator('#review').tap();
      assert.match(await page.locator('#result').innerText(), /07:25/); assert.ok(await page.locator('.grid').evaluate(el => getComputedStyle(el).gridTemplateColumns.split(' ').length === 1), 'mobile content did not collapse');
      report.mobile.pass = true;
    } catch (error) { report.mobile.issues.push(error instanceof Error ? error.message : String(error)); } finally { await mobile.close(); }

    const reducedMotion = await browser.newContext({ offline: true, viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
    try {
      const page = await reducedMotion.newPage(); await page.goto(pathToFileURL(path.join(root, 'index.html')).href);
      assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior), 'auto', 'reduced motion did not disable smooth scroll');
      assert.equal(await page.locator('#main').getAttribute('id'), 'main'); assert.equal(await page.locator('section').count(), 3);
      report.reducedMotion.pass = true;
    } catch (error) { report.reducedMotion.issues.push(error instanceof Error ? error.message : String(error)); } finally { await reducedMotion.close(); }
  } finally { await browser.close(); }
  if (!report.desktop.pass || !report.mobile.pass || !report.reducedMotion.pass) throw new Error(JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  console.log('PASS motion composition');
}
run().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
