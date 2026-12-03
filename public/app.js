const get = id => document.getElementById(id);
const setText = (id, value) => { get(id).textContent = value; };
const form = get('filters');
const controls = form.elements;
const dashboard = get('dashboard');
const feedback = get('feedback');

const count = new Intl.NumberFormat('en-US');
const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const dateText = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const fullDate = new Intl.DateTimeFormat('en-US', {
  month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC',
});
const number = value => count.format(value);
const dollars = value => value === null ? '—' : currency.format(value);
const percent = value => value === null ? '—' : `${(value * 100).toFixed(2)}%`;
const points = value => {
  const rounded = Number((value * 100).toFixed(2));
  const sign = rounded > 0 ? '+' : '';
  return `${sign}${rounded.toFixed(2)} pp`;
};
const shortDate = value => dateText.format(new Date(value));
const longDate = value => fullDate.format(new Date(value));

let lastRequest;
let bounds;

function renderWatch({ watch, filters }) {
  get('watch').hidden = !watch;
  if (!watch) return;
  setText('watch-title', `Investigate ${watch.name}`);
  const { priorRate, currentRate, change } = watch.comparison;
  setText('watch-detail',
    `Error rate rose from ${percent(priorRate)} to ${percent(currentRate)} (${points(change)}) in the 7 days ending ${shortDate(filters.to)} versus the previous 7.`);
  const action = get('watch-action');
  action.hidden = filters.service === watch.name;
  action.onclick = () => {
    controls.service.value = watch.name;
    controls.from.value = filters.from;
    controls.to.value = filters.to;
    controls.q.value = '';
    controls.service.focus();
    form.requestSubmit();
  };
}

function renderTrend(daily) {
  get('chart-legend').hidden = !daily.some(day => day.observed < day.expected);
  const maxRate = Math.max(0.0025, ...daily.map(day => day.errorRate ?? 0));
  const scaleStep = maxRate <= .025 ? .0025 : .01;
  const scale = Math.ceil(maxRate / scaleStep) * scaleStep;
  const layout = document.createElement('div');
  layout.className = 'chart-layout';
  const axis = document.createElement('div');
  axis.className = 'chart-axis';
  axis.setAttribute('aria-hidden', 'true');
  for (const share of [1, .75, .5, .25, 0]) {
    const tick = document.createElement('span');
    tick.textContent = `${Number((scale * share * 100).toFixed(2))}%`;
    axis.append(tick);
  }

  const plot = document.createElement('div');
  plot.className = 'chart-plot';
  plot.setAttribute('role', 'group');
  plot.setAttribute('aria-label', 'Daily error rates. Use the left and right arrow keys to change day.');
  const description = day => {
    const coverage = day.observed < day.expected
      ? ` · ${day.observed} of ${day.expected} service-region records · Missing data for ${day.missingServices.join(', ')}`
      : '';
    if (day.errorRate === null) {
      const reason = day.observed ? 'No requests recorded' : 'No data recorded';
      return `${shortDate(day.date)} · ${reason}${coverage}`;
    }
    return `${shortDate(day.date)} · ${percent(day.errorRate)} error rate · ${number(day.errors)} of ${number(day.requests)} requests failed${coverage}`;
  };

  const bars = daily.map(day => {
    const button = document.createElement('button');
    button.className = 'chart-bar';
    button.type = 'button';
    button.title = description(day);
    button.setAttribute('aria-label', button.title);
    button.toggleAttribute('data-partial', day.observed < day.expected);
    button.toggleAttribute('data-missing', day.errorRate === null);
    const bar = document.createElement('span');
    bar.style.height = `${(day.errorRate ?? 0) / scale * 100}%`;
    button.append(bar);
    return button;
  });

  let selected = bars.length - 1;
  function selectDay(index, focus = false) {
    bars[selected].tabIndex = -1;
    bars[selected].setAttribute('aria-pressed', 'false');
    selected = index;
    bars[index].tabIndex = 0;
    bars[index].setAttribute('aria-pressed', 'true');
    if (focus) bars[index].focus();
    setText('day-detail', description(daily[index]));
  }

  bars.forEach((bar, index) => {
    bar.tabIndex = -1;
    bar.setAttribute('aria-pressed', 'false');
    bar.onclick = () => selectDay(index);
    bar.onkeydown = event => {
      const destinations = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: bars.length - 1 };
      if (!Object.hasOwn(destinations, event.key)) return;
      event.preventDefault();
      selectDay(Math.max(0, Math.min(bars.length - 1, destinations[event.key])), true);
    };
  });
  plot.append(...bars);

  const dates = document.createElement('div');
  dates.className = 'chart-dates';
  for (const index of new Set([0, Math.floor((daily.length - 1) / 2), daily.length - 1])) {
    const label = document.createElement('span');
    label.textContent = shortDate(daily[index].date);
    dates.append(label);
  }
  layout.append(axis, plot, dates);
  get('chart').replaceChildren(layout);
  selectDay(selected);
}

function renderServices(services, watch) {
  const rows = services.map(item => {
    const row = document.createElement('tr');
    row.toggleAttribute('data-watch', item.name === watch?.name);
    const label = document.createElement('th');
    label.scope = 'row';
    label.textContent = item.name;
    const region = document.createElement('small');
    region.textContent = item.regions.join(', ');
    label.append(region);
    row.append(label);
    const comparison = item.comparison?.change;
    const values = [
      item.coverage.observed ? number(item.requests) : '—',
      item.coverage.observed ? number(item.errors) : '—',
      percent(item.errorRate),
      comparison === undefined ? '—' : points(comparison),
      item.medianP95Ms === null ? '—' : `${number(item.medianP95Ms)} ms`,
      dollars(item.costUsd),
    ];
    for (const value of values) row.insertCell().textContent = value;
    row.cells[4].toggleAttribute('data-up', comparison >= .005);
    row.cells[4].toggleAttribute('data-down', comparison <= -.005);
    if (comparison === undefined) row.cells[4].title = 'Requires two complete weeks with traffic.';
    if (item.costSamples < item.coverage.observed) row.cells[6].title = 'Some spend values are unavailable.';
    return row;
  });
  get('service-rows').replaceChildren(...rows);
}

function render(data) {
  const { summary, quality, services, daily, watch } = data;
  const empty = quality.observed === 0;
  setText('requests', empty ? '—' : number(summary.requests));
  setText('coverage', `${quality.observed} of ${quality.expected} service-region records`);
  setText('error-rate', percent(summary.errorRate));
  setText('errors', empty ? 'No recorded traffic' : `${number(summary.errors)} failed requests`);
  setText('spend', dollars(summary.costUsd));
  setText('spend-coverage', quality.missingCost
    ? `${quality.missingCost} recorded cost ${quality.missingCost === 1 ? 'value' : 'values'} unavailable`
    : `${summary.costSamples} valid cost records · USD`);

  renderWatch(data);
  renderTrend(daily);
  renderServices(services, watch);
  get('trend').hidden = quality.expected === 0;
  get('services').hidden = !services.length;
  setText('data-summary', `Data coverage · ${quality.observed} of ${quality.expected} records`);
  const duplicateWord = quality.duplicates === 1 ? 'duplicate' : 'duplicates';
  const conflictWord = quality.conflicts === 1 ? 'record' : 'records';
  setText('data-detail',
    `This view has ${quality.expected - quality.observed} missing records, ${quality.missingLatency} unavailable latency values, and ${quality.missingCost} unavailable cost values. Across the source, ${quality.duplicates} exact ${duplicateWord}, ${quality.conflicts} conflicting ${conflictWord}, and ${quality.invalidRows} invalid rows were excluded.`);
  dashboard.hidden = false;
}

async function load(params = new URLSearchParams()) {
  lastRequest?.abort();
  const controller = new AbortController();
  lastRequest = controller;
  delete feedback.dataset.error;
  feedback.textContent = 'Loading usage data…';
  dashboard.setAttribute('aria-busy', 'true');

  try {
    const response = await fetch(`/api/usage?${params}`, { signal: controller.signal });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Unable to load usage data.');
    if (controller.signal.aborted) return;
    if (!bounds) {
      bounds = data.bounds;
      setText('data-window', `${shortDate(bounds.from)} – ${longDate(bounds.to)}`);
      for (const name of ['from', 'to']) {
        controls[name].min = bounds.from;
        controls[name].max = bounds.to;
        controls[name].value = data.filters[name];
      }
      for (const service of data.availableServices) controls.service.add(new Option(service, service));
      for (const control of controls) control.disabled = false;
    }
    render(data);
    feedback.textContent = data.quality.observed ? '' : 'No usage records match these filters.';
  } catch (error) {
    if (controller.signal.aborted) return;
    dashboard.hidden = true;
    feedback.dataset.error = '';
    feedback.textContent = error.message === 'Failed to fetch' ? 'Could not reach the usage API.' : error.message;
    const retry = document.createElement('button');
    retry.className = 'retry';
    retry.type = 'button';
    retry.textContent = 'Retry';
    retry.onclick = () => load(params);
    feedback.append(retry);
  } finally {
    if (!controller.signal.aborted) dashboard.removeAttribute('aria-busy');
  }
}

form.addEventListener('submit', event => {
  event.preventDefault();
  load(new URLSearchParams(new FormData(form)));
});
form.addEventListener('reset', event => {
  event.preventDefault();
  controls.service.value = '';
  controls.q.value = '';
  controls.from.value = bounds.from;
  controls.to.value = bounds.to;
  form.requestSubmit();
});
load();
