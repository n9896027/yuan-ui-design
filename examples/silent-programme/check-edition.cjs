/* Inspect actual painted image geometry and visible slots in offline Chromium. */
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

function inspect({ films, venue, portrait, dark }) {
  const style = el => getComputedStyle(el);
  const requireTrue = (ok, label) => { if (!ok) throw new Error(label); };
  const overflow = document.documentElement.scrollWidth - innerWidth;
  requireTrue(overflow === 0, 'horizontal overflow ' + overflow);
  requireTrue(style(document.body).backgroundColor === (dark ? 'rgb(23, 27, 24)' : 'rgb(244, 240, 231)'), 'theme');
  const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const colors = new Set();
  for (const el of document.querySelectorAll('*')) {
    const css = style(el);
    for (const key of ['color','backgroundColor','borderTopColor','borderBottomColor','borderLeftColor',
      'borderRightColor','outlineColor','textDecorationColor','fill','stroke','backgroundImage','boxShadow']) {
      for (const match of css[key].matchAll(/(?:rgba?|color|oklch|oklab|lab|lch)\([^()]+\)/g)) colors.add(match[0]);
    }
  }
  requireTrue(colors.size > 2, 'missing palette');
  for (const color of colors) {
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 1, 1);
    const [r,g,b,a] = ctx.getImageData(0, 0, 1, 1).data;
    if (a && g < r && g < b) {
      const hue = r > b ? 360 - 60 * (b-g)/(r-g) : 240 + 60 * (r-g)/(b-g);
      requireTrue(hue < 250 || hue > 325, 'purple ' + color);
    }
  }
  const cards = [...document.querySelectorAll('.film')];
  requireTrue(cards.length === 3 && films.length === 3, 'film count');
  cards.forEach((card, index) => {
    const film = films[index];
    const slot = card.querySelector('.slot');
    requireTrue(card.dataset.filmId === film.id && slot.checkVisibility() &&
      slot.innerText === film.time + '–' + film.end + ' · ' + (film.venue || venue), 'slot ' + film.id);
    const image = card.querySelector('img');
    const frame = card.querySelector('.image-frame');
    frame.scrollIntoView({ block: 'center', behavior: 'instant' });
    const box = image.getBoundingClientRect();
    const clip = frame.getBoundingClientRect();
    const css = style(image);
    requireTrue(image.naturalWidth && image.naturalHeight && image.checkVisibility() &&
      css.objectFit === 'contain' && css.objectPosition === '50% 50%' && style(frame).overflow === 'hidden',
    'unknown placement');
    const scale = Math.min(box.width / image.naturalWidth, box.height / image.naturalHeight);
    const w = image.naturalWidth * scale, h = image.naturalHeight * scale;
    const region = film.composition.protectedRegion;
    const x = box.x + (box.width - w)/2 + w * region.x;
    const y = box.y + (box.height - h)/2 + h * region.y;
    requireTrue(scale > 0 && x >= Math.max(clip.left, 0) && x + w * region.width <= Math.min(clip.right, innerWidth)
      && y >= Math.max(clip.top, 0) && y + h * region.height <= Math.min(clip.bottom, innerHeight),
    'clipped protection ' + film.id);
    requireTrue(portrait ? clip.height > clip.width && w > clip.width : clip.width > clip.height && w <= clip.width,
      'expected real portrait crop or full landscape');
  });
  return cards.length;
}

async function run(browser, out) {
  const original = JSON.parse(fs.readFileSync(path.join(__dirname, 'programme.json')));
  const revised = structuredClone(original);
  Object.assign(revised.films[1], { time: '14:32', end: '15:07', venue: '东厅' });
  const source = path.join(out, 'revision.json');
  const edition = path.join(out, 'edition');
  fs.writeFileSync(source, JSON.stringify(revised));
  execFileSync('python3', ['-I', '-S', path.join(__dirname, 'edition.py'), '--data', source, '--out', edition]);
  const context = await browser.newContext({ offline: true, serviceWorkers: 'block' });
  try {
    const requests = [];
    context.on('request', req => { if (!/^(file|data):/.test(req.url())) requests.push(req.resourceType()); });
    await context.route('**/*', route => route.request().url().startsWith('file:') ? route.continue() : route.abort());
    const page = await context.newPage();
    page.on('websocket', () => requests.push('websocket'));
    page.on('pageerror', err => requests.push(err.message));
    let count = 0;
    for (const [label, file, data] of [
      ['original', path.join(__dirname, 'output/programme.html'), original],
      ['event', path.join(edition, 'programme.html'), revised],
      ['mobile', path.join(edition, 'mobile.html'), revised],
    ]) {
      await page.goto(pathToFileURL(file).href);
      for (const [width, height] of [[1440, 900], [375, 812]]) {
        await page.setViewportSize({ width, height });
        for (const colorScheme of ['light', 'dark']) {
          await page.emulateMedia({ colorScheme });
          const args = { ...data, portrait: label === 'mobile' || (label === 'event' && width === 375),
            dark: colorScheme === 'dark' };
          assert.equal(await page.evaluate(inspect, args), 3);
          assert.deepEqual(requests, []);
          console.log('PASS', label, width + 'x' + height, colorScheme, '3 protected, overflow=0px purple=0 external=0');
          count++;
          if (label === 'mobile' && width === 375 && args.dark) {
            for (const [content, error] of [
              ['.film img{width:150%;left:-25%}', /clipped protection/],
              ['.slot{color:rebeccapurple}', /purple/],
              ['main{min-width:600px}', /horizontal overflow/],
            ]) {
              const tag = await page.addStyleTag({ content });
              await assert.rejects(page.evaluate(inspect, args), error);
              await tag.evaluate(el => el.remove());
            }
          }
        }
      }
    }
    assert.equal(count, 12);
    assert.deepEqual(requests, []);
  } finally { await context.close(); }
}

async function main() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'programme-'));
  try {
    const browser = await chromium.launch({ headless: true });
    try { await run(browser, tmp); }
    finally { await browser.close(); }
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
