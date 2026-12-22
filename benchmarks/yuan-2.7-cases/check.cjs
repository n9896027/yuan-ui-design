const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

async function failNextWrite(page) {
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function () {
      Storage.prototype.setItem = original;
      throw new Error('Test write failure');
    };
  });
}

async function reading(page) {
  const review = page.locator('#review');
  assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior), 'auto');
  await failNextWrite(page);
  await review.click();
  assert.match(await page.locator('#status').innerText(), /尚未加入/);
  await review.press('Enter');
  assert.match(await page.locator('#status').innerText(), /已加入复核队列/);
  await page.reload();
  assert.ok(await review.isDisabled());
  assert.match(await page.locator('#status').innerText(), /07:25/);
  await page.locator('footer a').click();
  assert.ok(page.url().endsWith('#content'));
}

async function product(page) {
  const shell = page.locator('#shell');
  const port = page.locator('#port');
  const save = page.locator('#save');
  const retry = page.locator('#retry');
  const status = page.locator('#status');
  assert.ok(await page.locator('.fallback').isVisible());
  await port.selectOption('hdmi');
  await save.click();
  assert.match(await status.innerText(), /已保存到本机 · 橄榄绿 \/ HDMI 1/);
  await shell.selectOption('sand');
  assert.ok(await save.isDisabled());
  assert.match(await status.innerText(), /冲突/);
  await page.reload();
  assert.equal(await shell.inputValue(), 'olive');
  assert.equal(await port.inputValue(), 'hdmi');
  await port.selectOption('usb');
  await shell.selectOption('sand');
  await failNextWrite(page);
  await save.click();
  assert.match(await status.innerText(), /未保存/);
  await retry.click();
  assert.ok(await retry.isHidden());
  await page.reload();
  assert.match(await status.innerText(), /已读回 · 砂岩白 \/ USB-C/);
  await page.evaluate(() => localStorage.setItem('northline:configuration:v1', 'broken'));
  await page.reload();
  assert.ok(await save.isDisabled());
  assert.equal(await page.evaluate(() => localStorage.getItem('northline:configuration:v1')), 'broken');
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  try {
    for (const [name, check] of [['web-reading', reading], ['product-3d', product]]) {
      for (const width of [1280, 375]) {
        const context = await browser.newContext({
          offline: true, isMobile: width === 375, viewport: { width, height: 800 }, reducedMotion: 'reduce',
        });
        try {
          const page = await context.newPage();
          const errors = [];
          page.on('request', request => { if (/^https?:/i.test(request.url())) errors.push(request.url()); });
          page.on('pageerror', error => errors.push(error.message));
          await page.goto(pathToFileURL(path.join(__dirname, name, 'index.html')).href);
          assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
          await check(page);
          assert.deepEqual(errors, []);
          console.log('PASS', name, width);
        } finally { await context.close(); }
      }
    }
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
