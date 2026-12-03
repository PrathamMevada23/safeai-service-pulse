const DAY = 86_400_000;
const WATCH_THRESHOLD = 0.005;

export function isDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(+date) && date.toISOString().slice(0, 10) === value;
}

function shift(date, days) {
  return new Date(Date.parse(date) + days * DAY).toISOString().slice(0, 10);
}

const nonnegative = value => Number.isFinite(value) && value >= 0;

export function prepareUsage(rawRows) {
  const groups = new Map();
  const quality = { duplicates: 0, normalizedNames: 0, conflicts: 0, invalidRows: 0 };

  for (const raw of rawRows) {
    const { date, requests, errors, p95_ms, cost_usd } = raw ?? {};
    const service = typeof raw?.service === 'string' ? raw.service.trim().toLowerCase() : '';
    const region = typeof raw?.region === 'string' ? raw.region.trim() : '';
    if (!isDate(date) || !service || !region || !Number.isSafeInteger(requests) ||
        requests < 0 || !Number.isSafeInteger(errors) || errors < 0 || errors > requests) {
      quality.invalidRows++;
      continue;
    }

    const canonical = raw.service === service;
    if (!canonical) quality.normalizedNames++;
    const key = JSON.stringify([date, service, region]);
    const group = groups.get(key) ?? [];
    group.push({ canonical, metrics: [requests, errors, p95_ms ?? null, cost_usd ?? null] });
    groups.set(key, group);
  }

  const rows = [];
  for (const [key, group] of groups) {
    const variants = new Map();
    for (const entry of group) {
      const signature = JSON.stringify(entry.metrics);
      const existing = variants.get(signature);
      if (existing) quality.duplicates++;
      if (!existing || entry.canonical) variants.set(signature, entry);
    }

    const candidates = [...variants.values()];
    const canonical = candidates.filter(entry => entry.canonical);
    const preferred = canonical.length ? canonical : candidates;
    quality.conflicts += candidates.length - (preferred.length === 1 ? 1 : 0);
    if (preferred.length !== 1) continue;

    const [date, service, region] = JSON.parse(key);
    const [requests, errors, latency, cost] = preferred[0].metrics;
    rows.push({
      date, service, region, requests, errors,
      p95Ms: nonnegative(latency) ? latency : null,
      costCents: nonnegative(cost) ? Math.round(cost * 100) : null,
    });
  }

  rows.sort((a, b) => a.date.localeCompare(b.date) || a.service.localeCompare(b.service));
  const inventory = new Map();
  for (const row of rows) {
    const regions = inventory.get(row.service) ?? new Set();
    regions.add(row.region);
    inventory.set(row.service, regions);
  }

  return {
    rows, quality,
    services: [...inventory].sort(([a], [b]) => a.localeCompare(b))
      .map(([name, regions]) => ({ name, regions: [...regions].sort() })),
    bounds: { from: rows.at(0)?.date, to: rows.at(-1)?.date },
  };
}

function totals(rows) {
  const aggregate = { requests: 0, errors: 0, costCents: 0, costSamples: 0 };
  for (const row of rows) {
    aggregate.requests += row.requests;
    aggregate.errors += row.errors;
    if (row.costCents !== null) {
      aggregate.costCents += row.costCents;
      aggregate.costSamples++;
    }
  }
  return {
    requests: aggregate.requests,
    errors: aggregate.errors,
    errorRate: aggregate.requests ? aggregate.errors / aggregate.requests : null,
    costUsd: aggregate.costSamples ? aggregate.costCents / 100 : null,
    costSamples: aggregate.costSamples,
  };
}

function median(values) {
  const sorted = values.filter(value => value !== null).sort((a, b) => a - b);
  if (!sorted.length) return null;
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function compareWeeks(rows, from, to, regionCount) {
  const previousStart = shift(to, -13);
  if (from > previousStart) return null;
  const recentStart = shift(to, -6);
  const recent = rows.filter(row => row.date >= recentStart);
  const previous = rows.filter(row => row.date >= previousStart && row.date < recentStart);
  if (recent.length !== 7 * regionCount || previous.length !== 7 * regionCount) return null;
  const currentRate = totals(recent).errorRate;
  const priorRate = totals(previous).errorRate;
  if (currentRate === null || priorRate === null) return null;
  return { currentRate, priorRate, change: currentRate - priorRate };
}

export function buildDashboard(usage, { service = '', from, to, q = '' } = {}) {
  from ||= usage.bounds.from;
  to ||= usage.bounds.to;
  if (!isDate(from) || !isDate(to) || from > to ||
      from < usage.bounds.from || to > usage.bounds.to) {
    throw new RangeError('Choose a valid date range within the dataset.');
  }
  if (service && !usage.services.some(item => item.name === service)) {
    throw new RangeError('Choose a service from the dataset.');
  }

  const query = q.trim().toLowerCase();
  const matched = usage.services.filter(item =>
    (!service || item.name === service) &&
    (item.name.includes(query) || item.regions.some(region => region.includes(query))));
  const names = new Set(matched.map(item => item.name));
  const rows = usage.rows.filter(row => names.has(row.service) && row.date >= from && row.date <= to);
  const dayCount = (Date.parse(to) - Date.parse(from)) / DAY + 1;
  const expectedPerDay = matched.reduce((sum, item) => sum + item.regions.length, 0);

  const services = matched.map(item => {
    const sample = rows.filter(row => row.service === item.name);
    return {
      ...item, ...totals(sample),
      medianP95Ms: median(sample.map(row => row.p95Ms)),
      coverage: { observed: sample.length, expected: dayCount * item.regions.length },
      comparison: compareWeeks(sample, from, to, item.regions.length),
    };
  }).sort((a, b) => b.errors - a.errors || a.name.localeCompare(b.name));

  const watch = services.reduce((worst, item) => {
    const change = item.comparison?.change;
    return change >= WATCH_THRESHOLD && (!worst || change > worst.comparison.change) ? item : worst;
  }, null);
  const daily = Array.from({ length: dayCount }, (_, index) => {
    const date = shift(from, index);
    const sample = rows.filter(row => row.date === date);
    const observedByService = new Map();
    for (const row of sample) {
      observedByService.set(row.service, (observedByService.get(row.service) ?? 0) + 1);
    }
    const missingServices = matched
      .filter(item => (observedByService.get(item.name) ?? 0) < item.regions.length)
      .map(item => item.name);
    return { date, ...totals(sample), observed: sample.length, expected: expectedPerDay, missingServices };
  });

  return {
    bounds: usage.bounds,
    filters: { service, from, to, q },
    availableServices: usage.services.map(item => item.name),
    summary: totals(rows),
    quality: {
      ...usage.quality,
      observed: rows.length,
      expected: expectedPerDay * dayCount,
      missingLatency: rows.filter(row => row.p95Ms === null).length,
      missingCost: rows.filter(row => row.costCents === null).length,
    },
    services, daily, watch,
  };
}
