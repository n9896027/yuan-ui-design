#!/usr/bin/env node
/*
 * Run fast, headless DOM accessibility and mobile tap-target geometry checks
 * against a local HTML file or http(s) URL using Playwright Chromium.
 * Outputs local-runtime JSON diagnostics; never replaces axe-core, real
 * 200% browser zoom, or assistive technology verification.
 */
import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

function usage() {
  return 'Usage: node a11y-dom-checks.mjs <url-or-html-path> [--width 390] [--height 844] [--out report.json]';
}

function fail(message) {
  throw new Error(message);
}

function parseArgs(argv) {
  const positional = [];
  const options = { width: 390, height: 844, out: null };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (!arg.startsWith('--')) {
      positional.push(arg);
    } else if (['--width', '--height', '--out'].includes(arg)) {
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) fail(`${usage()}\nMissing value for ${arg}`);
      options[arg.slice(2)] = next;
      i += 1;
    } else {
      fail(`${usage()}\nUnknown option: ${arg}`);
    }
  }
  if (positional.length !== 1) fail(usage());
  for (const key of ['width', 'height']) {
    const num = Number(options[key]);
    if (!Number.isInteger(num) || num < 160 || num > 4000) {
      fail(`${key} must be an integer between 160 and 4000`);
    }
    options[key] = num;
  }
  return { ...options, target: positional[0] };
}

function resolveTarget(input) {
  const candidate = path.resolve(input);
  if (existsSync(candidate)) {
    return { targetUrl: pathToFileURL(candidate).href, inputKind: 'file' };
  }
  let parsed;
  try {
    parsed = new URL(input);
  } catch {
    fail(`Target is neither an existing file nor a valid URL: ${input}`);
  }
  if (!['http:', 'https:', 'file:'].includes(parsed.protocol)) {
    fail(`Unsupported protocol: ${parsed.protocol}`);
  }
  if (parsed.username || parsed.password) {
    fail('URL must not contain embedded credentials');
  }
  return { targetUrl: parsed.href, inputKind: parsed.protocol === 'file:' ? 'file' : 'url' };
}

function resolvePlaywright() {
  const candidates = [
    path.join(process.cwd(), 'package.json'),
    new URL('../../../package.json', import.meta.url),
  ];
  for (const pkg of candidates) {
    try {
      return createRequire(pkg)('playwright');
    } catch {
      // Try next resolution root
    }
  }
  try {
    return createRequire(import.meta.url)('playwright');
  } catch {
    fail('Playwright was not found. Run npm ci in the repository root first.');
  }
}

async function runChecks(targetUrl, width, height) {
  const { chromium } = resolvePlaywright();
  let browser;
  let context;
  try {
    browser = await chromium.launch({ headless: true });
    context = await browser.newContext({ viewport: { width, height } });
    const page = await context.newPage();
    const response = await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: 20000 });
    if (response && !response.ok()) fail('Navigation failed: HTTP ' + response.status());
    await page.waitForTimeout(150);

    const results = await page.evaluate((vp) => {
      function isVisible(el) {
        if (!el || el.closest('[aria-hidden="true"]') || el.hasAttribute('hidden')) return false;
        const style = window.getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) {
          return false;
        }
        const rect = el.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0;
      }

      function shortLabel(el) {
        const text = (el.getAttribute('aria-label') || el.innerText || el.value || '').trim().replace(/\s+/g, ' ');
        return text.slice(0, 60);
      }

      const lang = (document.documentElement.getAttribute('lang') || '').trim();
      const title = (document.title || '').trim();
      const viewportContent = document.querySelector('meta[name="viewport"]')?.getAttribute('content') || '';
      const maxScaleMatch = viewportContent.match(/maximum-scale\s*=\s*([0-9.]+)/i);
      const blocksZoom = /user-scalable\s*=\s*(no|0)/i.test(viewportContent)
        || (maxScaleMatch ? Number(maxScaleMatch[1]) < 2 : false);

      const skippedInputTypes = new Set(['hidden', 'submit', 'button', 'reset', 'image']);
      const controls = Array.from(document.querySelectorAll('input, select, textarea'));
      const orphanedFormControls = [];
      let totalFormControls = 0;

      for (const ctrl of controls) {
        if (ctrl.tagName === 'INPUT' && skippedInputTypes.has((ctrl.type || 'text').toLowerCase())) continue;
        if (!isVisible(ctrl)) continue;
        totalFormControls += 1;

        const hasAssociatedLabel = Boolean(ctrl.labels && ctrl.labels.length > 0) || Boolean(ctrl.closest('label'));
        const hasAriaLabel = Boolean((ctrl.getAttribute('aria-label') || '').trim());
        const labelledByIds = (ctrl.getAttribute('aria-labelledby') || '').trim().split(/\s+/).filter(Boolean);
        const hasAriaLabelledBy = labelledByIds.some((id) => {
          const ref = document.getElementById(id);
          return Boolean(ref && (ref.textContent || '').trim());
        });

        if (!hasAssociatedLabel && !hasAriaLabel && !hasAriaLabelledBy) {
          orphanedFormControls.push({
            tag: ctrl.tagName.toLowerCase(),
            type: ctrl.tagName === 'INPUT' ? (ctrl.type || 'text').toLowerCase() : null,
            id: ctrl.id || null,
            name: ctrl.getAttribute('name') || null,
            placeholder: ctrl.getAttribute('placeholder') || null,
          });
        }
      }

      const interactiveSelector = [
        'a[href]',
        'button',
        'summary',
        'input:not([type="hidden"])',
        'select',
        'textarea',
        '[role="button"]',
        '[role="tab"]',
        '[role="menuitem"]',
        '[role="switch"]',
      ].join(', ');

      const interactiveEls = Array.from(document.querySelectorAll(interactiveSelector));
      const belowWcag22AA = [];
      const belowMobileRecommended48 = [];
      let totalTapTargets = 0;

      for (const el of interactiveEls) {
        if (el.hasAttribute('disabled') || el.getAttribute('aria-disabled') === 'true') continue;
        if (!isVisible(el)) continue;
        const rect = el.getBoundingClientRect();
        const style = window.getComputedStyle(el);
        const isInlineTextLink = el.tagName === 'A'
          && style.display === 'inline'
          && Boolean(el.closest('p, li, dd, dt, blockquote, figcaption'));
        if (isInlineTextLink) continue;

        totalTapTargets += 1;
        const item = {
          tag: el.tagName.toLowerCase(),
          id: el.id || null,
          label: shortLabel(el),
          width: Math.round(rect.width * 10) / 10,
          height: Math.round(rect.height * 10) / 10,
        };
        if (rect.width < 24 || rect.height < 24) {
          belowWcag22AA.push(item);
        }
        if (vp.width <= 768 && (rect.width < 48 || rect.height < 48)) {
          belowMobileRecommended48.push(item);
        }
      }

      return {
        documentChecks: {
          lang,
          hasLang: Boolean(lang),
          title,
          hasTitle: Boolean(title),
          viewportContent,
          blocksZoom,
        },
        formControls: {
          totalChecked: totalFormControls,
          orphanedCount: orphanedFormControls.length,
          orphaned: orphanedFormControls.slice(0, 30),
        },
        tapTargets: {
          totalChecked: totalTapTargets,
          belowWcag22AACount: belowWcag22AA.length,
          belowWcag22AA: belowWcag22AA.slice(0, 30),
          belowMobileRecommended48Count: belowMobileRecommended48.length,
          belowMobileRecommended48: belowMobileRecommended48.slice(0, 30),
        },
      };
    }, { width, height });

    return results;
  } finally {
    if (context) await context.close().catch(() => {});
    if (browser) await browser.close().catch(() => {});
  }
}

async function main() {
  if (process.argv.slice(2).includes('--help')) {
    console.log(usage());
    return;
  }
  const options = parseArgs(process.argv.slice(2));
  const { targetUrl, inputKind } = resolveTarget(options.target);
  const checks = await runChecks(targetUrl, options.width, options.height);
  const report = {
    evidenceLevel: 'local-runtime',
    scopeNote: 'Automated DOM/geometry baseline; does not replace axe-core, real 200% browser zoom, or assistive technology testing.',
    inputKind,
    viewport: { width: options.width, height: options.height },
    ...checks,
  };
  const json = `${JSON.stringify(report, null, 2)}\n`;
  if (options.out) {
    const outPath = path.resolve(options.out);
    await mkdir(path.dirname(outPath), { recursive: true });
    await writeFile(outPath, json, { encoding: 'utf8', flag: 'wx' });
  }
  process.stdout.write(json);
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
