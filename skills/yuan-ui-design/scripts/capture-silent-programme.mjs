import { createRequire } from 'node:module';
import { lstat, readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

if (process.argv.length !== 3) throw new Error('Expected one programme output directory');
const out = path.resolve(process.argv[2]);
async function source(name) {
  const file = path.join(out, name);
  if (!(await lstat(file)).isFile()) throw new Error('Expected a regular programme file');
  return file;
}

const { social_pages: pages } = JSON.parse(await readFile(await source('manifest.json'), 'utf8'));
if (!Array.isArray(pages) || pages.length < 2 || !pages.includes('social-cover')
    || new Set(pages).size !== pages.length
    || !pages.every(name => typeof name === 'string' && /^social-[a-z0-9][a-z0-9_-]*$/.test(name))) {
  throw new Error('Invalid social page names');
}
const files = await Promise.all(['programme', ...pages].map(name => source(name + '.html')));
const require = createRequire(path.join(process.cwd(), 'package.json'));
const { chromium } = require('playwright');
const launchOptions = { headless: true };
if (process.env.PLAYWRIGHT_EXECUTABLE_PATH) launchOptions.executablePath = process.env.PLAYWRIGHT_EXECUTABLE_PATH;
else if (process.env.PLAYWRIGHT_CHROMIUM_CHANNEL) launchOptions.channel = process.env.PLAYWRIGHT_CHROMIUM_CHANNEL;
const browser = await chromium.launch(launchOptions);
try {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1, offline: true, javaScriptEnabled: false,
  });
  try {
    const page = await context.newPage();
    await page.goto(pathToFileURL(files[0]).href);
    const pdf = await page.pdf({ format: 'A4', printBackground: true, preferCSSPageSize: true });
    await writeFile(path.join(out, 'programme.pdf'), pdf, { flag: 'wx' });
    await page.setViewportSize({ width: 1200, height: 1500 });
    for (const [index, name] of pages.entries()) {
      await page.goto(pathToFileURL(files[index + 1]).href);
      await writeFile(path.join(out, name + '.png'), await page.screenshot(), { flag: 'wx' });
    }
  } finally { await context.close(); }
} finally { await browser.close(); }
