import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { buildDashboard, prepareUsage } from '../usage.js';

const raw = JSON.parse(await readFile(new URL('../service-usage.json', import.meta.url)));

test('cleans the supplied snapshot without inventing missing observations', () => {
  const usage = prepareUsage(raw);
  assert.equal(usage.rows.length, 239);
  assert.equal(usage.services.length, 8);
  assert.deepEqual(usage.quality, {
    duplicates: 1, normalizedNames: 1, conflicts: 1, invalidRows: 0,
  });

  const row = (date, service) => usage.rows.find(item => item.date === date && item.service === service);
  assert.equal(row('2026-10-19', 'payments-api').requests, 95_398);
  assert.equal(row('2026-10-19', 'web-gateway'), undefined);
  assert.equal(row('2026-10-09', 'search').costCents, null);
  assert.equal(row('2026-10-09', 'search').requests, 273_809);
  assert.equal(row('2026-10-05', 'media-resize').p95Ms, null);

  const all = buildDashboard(usage);
  assert.equal(all.summary.costUsd, 16_713.25);
  assert.equal(all.quality.expected, 240);
  assert.equal(all.quality.missingLatency, 2);
  assert.equal(all.quality.missingCost, 1);
  assert.deepEqual(all.daily.find(day => day.date === '2026-10-19').missingServices, ['web-gateway']);
  assert.deepEqual(all.daily.find(day => day.date === '2026-10-20').missingServices, []);
  assert.equal(all.services.find(item => item.name === 'web-gateway').comparison, null);
  assert.equal(all.watch.name, 'search');
});

test('filters inclusively, weights error rates by traffic, and leaves gaps unfilled', () => {
  const usage = prepareUsage(raw);
  const search = buildDashboard(usage, { q: ' AP-SOUTHEAST ', from: '2026-10-29', to: '2026-10-30' });
  assert.deepEqual(search.services.map(item => item.name), ['search']);
  assert.equal(search.daily.length, 2);
  assert.equal(search.summary.errorRate, (8_486 + 9_911) / (237_156 + 276_439));
  assert.equal(search.watch, null);

  const missing = buildDashboard(usage, { service: 'web-gateway', from: '2026-10-19', to: '2026-10-19' });
  assert.equal(missing.daily[0].observed, 0);
  assert.equal(missing.daily[0].expected, 1);
  assert.equal(missing.daily[0].errorRate, null);
  assert.deepEqual(missing.daily[0].missingServices, ['web-gateway']);
  assert.throws(() => buildDashboard(usage, { from: '2026-10-31', to: '2026-10-20' }), RangeError);
});
