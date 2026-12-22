#!/usr/bin/env node
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';

const validText = value => typeof value === 'string' && value.trim().length > 0;
function validate(report) {
  assert.deepEqual(Object.keys(report).sort(), ['criteria', 'ratings', 'reviewer', 'task', 'variants']);
  const { task, reviewer, variants, criteria, ratings } = report;
  assert.ok(validText(task) && validText(reviewer), 'task and reviewer required');
  for (const labels of [variants, criteria]) {
    assert.ok(Array.isArray(labels) && labels.length && labels.every(validText), 'empty review labels');
    assert.equal(new Set(labels.map(label => label.trim())).size, labels.length, 'duplicate label');
  }
  assert.ok(Array.isArray(ratings) && ratings.length === variants.length * criteria.length, 'incomplete matrix');
  const seen = new Set();
  let scored = 0;
  for (const row of ratings) {
    const { variant, criterion, score, evidence } = row;
    assert.deepEqual(Object.keys(row).sort(), ['criterion', 'evidence', 'score', 'variant']);
    assert.ok(variants.includes(variant) && criteria.includes(criterion) && validText(evidence), 'unknown rating or missing evidence');
    const key = JSON.stringify([variant, criterion]);
    assert.ok(!seen.has(key), 'duplicate rating');
    seen.add(key);
    if (score === null) continue;
    assert.ok(typeof score === 'string' && /^(?:[0-9]\.[0-9]|10\.0) \/ 10$/.test(score), 'expected 0.0 / 10 to 10.0 / 10');
    scored++;
  }
  assert.ok(scored, 'no scorable observations');
  return { scored, insufficient: ratings.length - scored };
}

const [input, ...rest] = process.argv.slice(2);
assert.ok(input && !rest.length, 'Usage: node check-review.mjs review.json | --self-test');
const test = input === '--self-test';
const report = JSON.parse(await readFile(test ? new URL('../templates/blind-review.json', import.meta.url) : input, 'utf8'));
const result = validate(report);
if (test) {
  assert.deepEqual(result, { scored: 3, insufficient: 1 });
  for (const value of ['0.0 / 10', '10.0 / 10']) {
    const copy = structuredClone(report);
    copy.ratings[0].score = value;
    validate(copy);
  }
  const invalid = [8.5, '8 / 10', '8.50 / 10', '10.1 / 10', '8.5 / 9', '-1.0 / 10', '8.5/10'];
  for (const score of invalid) {
    const copy = structuredClone(report);
    copy.ratings[0].score = score;
    assert.throws(() => validate(copy), /expected/);
  }
  for (const change of [
    rows => rows.pop(), rows => { rows[0] = rows[1]; }, rows => { rows[0].evidence = ''; },
    rows => rows.forEach(row => { row.score = null; }),
  ]) {
    const copy = structuredClone(report);
    change(copy.ratings);
    assert.throws(() => validate(copy));
  }
  console.log('PASS review contract: example, two endpoints, eleven rejected mutations');
} else {
  console.log('PASS review format only', result);
}
