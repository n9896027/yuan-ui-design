#!/usr/bin/env node
// Parse with Chromium so comments, inert templates and CSS cascade follow browser rules.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const bundled = new URL('../templates/variant-board.html', import.meta.url);
const args = process.argv.slice(2);
const selfTest = args[0] === '--self-test';
if (args.length > 1 || (args[0]?.startsWith('-') && !selfTest)) {
  throw new Error('Usage: node check-variant-board.mjs [board.html | --self-test]');
}
const html = await readFile(selfTest || !args.length ? bundled : args[0], 'utf8');
const require = createRequire(resolve('package.json'));
const { chromium } = require('playwright');

function inspect({ dark, width }) {
  const all = selector => [...document.querySelectorAll(selector)];
  const visible = el => el.checkVisibility({ opacityProperty: true, visibilityProperty: true })
    && el.offsetWidth > 0 && el.offsetHeight > 0;
  const check = (ok, message) => { if (!ok) throw new Error(message); };
  check(document.querySelector('meta[name="viewport"]')?.content.includes('width=device-width'), 'device viewport required');
  const cards = all('[data-variant]');
  check(cards.length >= 3 && cards.length <= 4, 'need 3–4 variants');
  check(new Set(cards.map(el => el.dataset.variant.trim())).size === cards.length
    && new Set(cards.map(el => el.innerText.trim())).size === cards.length, 'duplicate variants');
  const baseline = all('[data-baseline]');
  check(baseline.length === 1 && visible(baseline[0]) && baseline[0].innerText.trim()
    && !baseline[0].closest('[data-variant]') && !baseline[0].querySelector('[data-variant]'), 'separate baseline required');
  const boxes = cards.map(el => {
    check(el.dataset.variant.trim() && visible(el) && el.innerText.trim()
      && el.parentElement === cards[0].parentElement && !el.querySelector('[data-variant]'), 'independent visible variants required');
    const style = getComputedStyle(el);
    if (!dark) check(style.backgroundColor === 'rgb(255, 255, 255)' && ['Top','Bottom','Left','Right'].every(side =>
      style['border' + side + 'Width'] === '1px' && style['border' + side + 'Color'] === 'rgb(222, 217, 208)'), 'white cards and warm border');
    return el.getBoundingClientRect();
  });
  check(document.documentElement.scrollWidth <= width && boxes.every(b => b.left >= 0 && b.right <= width)
    && cards.every(el => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight), 'overflow');
  if (width === 375) check(boxes.every((box, i) => !i || (box.top >= boxes[i - 1].bottom && box.left === boxes[0].left)), '375px single column');
  else check(boxes.every((box, i) => !i || (box.top === boxes[0].top && box.left >= boxes[i - 1].right)), 'desktop comparison row');
  check(getComputedStyle(document.body).backgroundColor === (dark ? 'rgb(18, 17, 16)' : 'rgb(244, 241, 234)'), 'paper background');
  const root = getComputedStyle(document.documentElement);
  const palette = dark ? ['#ff9981','#f1ba65','#78d5af'] : ['#a33321','#865300','#12634c'];
  ['--brick','--amber','--jade'].forEach((key, i) =>
    check(root.getPropertyValue(key).trim().toLowerCase() === palette[i], 'semantic color ' + key));

  // Resolve CSS literals (including named, alpha, HSL and wide-gamut colors) to sRGB.
  const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const seen = new Set();
  function checkColor(value) {
    if (seen.has(value)) return;
    seen.add(value);
    if (!CSS.supports('color', value)) return;
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = value;
    ctx.fillRect(0, 0, 1, 1);
    const [r,g,b,a] = ctx.getImageData(0, 0, 1, 1).data;
    if (a && g === Math.min(r,g,b) && r !== g && b !== g) {
      const hue = r > b ? 360 - 60 * (b-g)/(r-g) : 240 + 60 * (r-g)/(b-g);
      check(hue < 250 || hue > 325, 'purple hue: ' + value);
    }
  }
  const colorValues = source => {
    for (const match of source.matchAll(/#[\da-f]{3,8}\b|(?:rgba?|hsla?|hwb|oklch|oklab|lab|lch|color)\([^()]*\)|\b[a-z]+\b/gi))
      checkColor(match[0]);
  };
  for (const node of all('style,[style],[fill],[stroke]')) {
    colorValues(node.matches('style') ? node.textContent : ['style','fill','stroke'].map(k => node.getAttribute(k)).join(' '));
  }
  for (const el of all('*')) {
    const style = getComputedStyle(el);
    for (const key of ['color','backgroundColor','borderColor','outlineColor','backgroundImage','boxShadow','fill','stroke'])
      colorValues(style[key]);
  }
  if (dark) {
    for (const svg of all('svg, [data-vector]')) {
      const liner = svg.parentElement.closest('.vector-paper');
      check(liner && getComputedStyle(liner).backgroundColor === 'rgb(250, 246, 236)'
        && getComputedStyle(liner).backgroundImage === 'none'
        && getComputedStyle(svg).backgroundColor === 'rgba(0, 0, 0, 0)', 'warm vector liner required');
      for (let node = svg; node; node = node.parentElement) {
        const style = getComputedStyle(node);
        check(style.filter === 'none' && style.mixBlendMode === 'normal' && style.opacity === '1', 'vector filter or blend');
      }
      check([...svg.querySelectorAll('*')].every(node => getComputedStyle(node).filter === 'none'), 'vector filter');
    }
  }
  return cards.length;
}

async function validate(page, input) {
  assert.doesNotMatch(input, /(?:^|[^\d.])100(?:\.0+)?vh\b/i, 'viewport height clipping');
  assert.doesNotMatch(input, /@import\b|url\s*\(\s*['"]?(?!['"#])[^)\s]|(?:https?:)?\/\/(?!www\.w3\.org\/)/i, 'external references');
  await page.setContent(input);
  assert.equal(await page.locator('script,base,link,iframe,object,embed,form,meta[http-equiv="refresh" i],[srcset]').count(), 0, 'active or external content');
  assert.ok(await page.evaluate(() => [...document.querySelectorAll('*')].every(el =>
    [...el.attributes].every(({name,value}) => !/^on/i.test(name)
      && (!/^(?:src|href|xlink:href|poster)$/i.test(name) || /^(?:#|data:image\/(?:jpeg|png|webp);base64,)/i.test(value))))), 'external attributes');
  const toggle = page.locator('#dark');
  assert.equal(await toggle.count(), 1, 'theme switch');
  let count;
  for (const width of [1440, 375]) {
    await page.setViewportSize({ width, height: 812 });
    for (const dark of [false, true]) {
      await page.emulateMedia({ colorScheme: dark ? 'dark' : 'light' });
      await toggle.setChecked(dark, { timeout: 1500 });
      count = await page.evaluate(inspect, { width, dark });
    }
  }
  return count;
}

const browser = await chromium.launch({ headless: true });
try {
  const context = await browser.newContext({ offline: true, javaScriptEnabled: false, serviceWorkers: 'block' });
  try {
    const requests = [];
    await context.route('**/*', route => { requests.push(route.request().resourceType()); return route.abort(); });
    const page = await context.newPage();
    const count = await validate(page, html);
    assert.deepEqual(requests, [], 'resource request');
    if (selfTest) {
      const css = await readFile(new URL('../templates/warm-paper.css', import.meta.url), 'utf8');
      assert.equal(await page.locator('#warm-paper').textContent(), '\n' + css);
      assert.equal(await page.locator('.vector-paper svg').count(), 1);
      const three = html.replace(/<article[^>]*data-variant="sequence"[\s\S]*?<\/article>/, '');
      assert.equal(await validate(page, three), 3);
      const add = rule => html.replace('</head>', '<style>' + rule + '</style></head>');
      const rejected = [
        [three.replace('data-variant="receipt"', ''), /3–4/],
        [html.replace('data-baseline=', 'data-removed='), /baseline/],
        [html.replace('drawing"', 'receipt"'), /duplicate/],
        [add('article:first-child{display:none}'), /visible/],
        [add('@import "//example.invalid/x";'), /external/],
        [add('main{height:100vh}'), /viewport/],
        [add('article{min-width:510px}'), /overflow/],
        [add('body{--unused:#ede9fe}'), /purple/],
        [add('h1{color:rgb(128, 0, 128)}'), /purple/],
        [add('h1{background:linear-gradient(white,#90f)}'), /purple/],
        [html.replace('width=device-width', 'width=1000'), /device viewport/],
        [add('h1{color:rebeccapurple}'), /purple/],
        [add('b{color:hsl(275 80% 50%)}'), /purple/],
        [add(':root:has(#dark:checked) svg{filter:invert(1)}'), /filter/],
        [add(':root:has(#dark:checked) .vector-paper{background:transparent}'), /liner/],
        [html.replace('class="vector-paper"', ''), /liner/],
        [add('@media (prefers-color-scheme:dark){figure{filter:invert(1)}}'), /filter/],
      ];
      for (const [bad, reason] of rejected) await assert.rejects(validate(page, bad), reason);
      console.log('PASS board controls: 3 variants, CSS parity and ' + rejected.length + ' rejected mutations');
    }
    console.log('PASS ' + count + ' variants and baseline, 1440px and 375px, light and dark, no requests');
  } finally { await context.close(); }
} finally { await browser.close(); }
