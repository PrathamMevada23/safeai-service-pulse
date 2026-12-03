import { useEffect, useRef, useState, type FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { Activity, AlertTriangle } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from './components/ui/alert';
import { Button } from './components/ui/button';
import { Input } from './components/ui/input';
import { NativeSelect, NativeSelectOption } from './components/ui/native-select';
import { ErrorTrend } from './components/error-trend';
import { ServiceTable } from './components/service-table';
import { count, dollars, fullDate, percent, points, shortDate, type Filters, type Usage } from './lib/usage';
import './style.css';

const emptyFilters: Filters = { service: '', q: '', from: '', to: '' };

async function loadUsage(filters: Filters | null, signal: AbortSignal) {
  const params = filters ? `?${new URLSearchParams(filters)}` : '';
  const response = await fetch(`/api/usage${params}`, { signal });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error ?? 'Unable to load usage data.');
  return body as Usage;
}

function Metrics({ data }: { data: Usage }) {
  const { summary, quality } = data;
  const metrics = [
    {
      label: 'Total requests', value: quality.observed ? count(summary.requests) : '—',
      detail: `${quality.observed} of ${quality.expected} service-region records`,
    },
    {
      label: 'Error rate', value: percent(summary.errorRate),
      detail: quality.observed ? `${count(summary.errors)} failed requests` : 'No recorded traffic',
    },
    {
      label: 'Recorded spend', value: dollars(summary.costUsd),
      detail: quality.missingCost
        ? `${quality.missingCost} recorded cost ${quality.missingCost === 1 ? 'value' : 'values'} unavailable`
        : `${summary.costSamples} valid cost records · USD`,
    },
  ];

  return (
    <section className="summary-strip" aria-label="Usage summary">
      {metrics.map(({ label, value, detail }) => (
        <article className="summary-metric" key={label}>
          <h2 className="text-sm font-medium text-muted-foreground">{label}</h2>
          <strong>{value}</strong>
          <p className="text-sm text-muted-foreground">{detail}</p>
        </article>
      ))}
    </section>
  );
}

function Dashboard() {
  const [data, setData] = useState<Usage | null>(null);
  const [catalog, setCatalog] = useState<Pick<Usage, 'bounds' | 'availableServices'> | null>(null);
  const [inputs, setInputs] = useState<Filters>(emptyFilters);
  const [request, setRequest] = useState<{ filters: Filters | null }>({ filters: null });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const serviceInput = useRef<HTMLSelectElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    loadUsage(request.filters, controller.signal).then(result => {
      if (controller.signal.aborted) return;
      setData(result);
      setCatalog(current => current ?? result);
      if (!request.filters) setInputs(result.filters);
      setLoading(false);
    }).catch((cause: unknown) => {
      if (controller.signal.aborted) return;
      setError(cause instanceof TypeError ? 'Could not reach the usage API.'
        : cause instanceof Error ? cause.message : 'Unable to load usage data.');
      setLoading(false);
    });
    return () => controller.abort();
  }, [request]);

  function apply(filters: Filters | null) {
    setLoading(true);
    setError('');
    setRequest({ filters });
  }

  function setScope(filters: Filters) {
    setInputs(filters);
    apply(filters);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    setScope({
      service: String(values.get('service') ?? ''),
      q: String(values.get('q') ?? ''),
      from: String(values.get('from') ?? ''),
      to: String(values.get('to') ?? ''),
    });
  }

  const watch = data?.watch;
  const quality = data?.quality;
  const bounds = catalog?.bounds;

  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-10 focus:rounded-md focus:bg-card focus:px-3 focus:py-2">
        Skip to dashboard
      </a>
      <header className="masthead">
        <div className="shell flex min-h-14 items-center justify-between gap-3 py-2">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Activity className="size-4 shrink-0 text-primary" aria-hidden="true" />
            Service Pulse
          </div>
          {bounds && <span className="text-right text-[.8125rem] tabular-nums text-muted-foreground">{shortDate(bounds.from)} – {fullDate(bounds.to)}</span>}
        </div>
      </header>

      <main id="main" className="shell grid gap-5 pt-7 pb-10 sm:pt-9">
        <div>
          <h1 className="text-[clamp(1.8rem,4vw,2.25rem)] leading-tight font-semibold tracking-[-0.035em]">Operations overview</h1>
          <p className="mt-1.5 text-sm text-muted-foreground">Daily traffic, reliability, and spend.</p>
        </div>

        <form className="filters" aria-label="Usage filters" onSubmit={submit} onReset={event => {
          event.preventDefault();
          if (bounds) setScope({ ...emptyFilters, ...bounds });
        }}>
          <label className="field">
            Service
            <NativeSelect ref={serviceInput} className="h-10" name="service" value={inputs.service}
              disabled={!bounds} onChange={event => setInputs({ ...inputs, service: event.target.value })}>
              <NativeSelectOption value="">All services</NativeSelectOption>
              {catalog?.availableServices.map(service => <NativeSelectOption key={service}>{service}</NativeSelectOption>)}
            </NativeSelect>
          </label>
          <label className="field">
            Search
            <Input className="h-10" type="search" name="q" placeholder="Name or region" maxLength={80}
              value={inputs.q} disabled={!bounds} onChange={event => setInputs({ ...inputs, q: event.target.value })} />
          </label>
          {(['from', 'to'] as const).map(name => (
            <label className="field" key={name}>
              {name === 'from' ? 'From' : 'To'}
              <Input className="h-10" name={name} type="date" required disabled={!bounds}
                min={bounds?.from} max={bounds?.to} value={inputs[name]}
                onInput={event => {
                  const value = event.currentTarget.value;
                  setInputs(current => ({ ...current, [name]: value }));
                }} />
            </label>
          ))}
          <div className="filter-actions">
            <Button className="h-10" type="submit" disabled={!bounds}>Apply filters</Button>
            <Button className="h-10" type="reset" disabled={!bounds} variant="ghost">Reset</Button>
          </div>
        </form>

        {error ? (
          <Alert variant="destructive">
            <AlertTriangle aria-hidden="true" />
            <AlertTitle>{error}</AlertTitle>
            <AlertDescription><Button variant="link" size="sm" className="h-auto p-0" onClick={() => apply(request.filters)}>Retry</Button></AlertDescription>
          </Alert>
        ) : <p role="status" className="empty:hidden text-sm text-muted-foreground">
          {loading ? 'Loading usage data…' : quality?.observed === 0 ? 'No usage records match these filters.' : ''}
        </p>}

        {data && quality && !error && (
          <div className="grid min-w-0 gap-5" aria-busy={loading}>
            {watch && (
              <Alert role="region" aria-labelledby="watch-title" className="notice">
                <AlertTriangle aria-hidden="true" />
                <div className="col-start-2 grid items-center justify-items-start gap-x-4 gap-y-2 sm:grid-cols-[minmax(0,1fr)_auto]">
                  <div>
                    <AlertTitle id="watch-title" role="heading" aria-level={2}>Investigate {watch.name}</AlertTitle>
                    <AlertDescription className="mt-0.5 text-inherit">
                      <p>Error rate rose from {percent(watch.comparison.priorRate)} to {percent(watch.comparison.currentRate)} ({points(watch.comparison.change)}) in the 7 days ending {shortDate(data.filters.to)} versus the previous 7.</p>
                    </AlertDescription>
                  </div>
                  {data.filters.service !== watch.name &&
                    <Button variant="ghost" size="sm" className="notice-action" onClick={() => {
                      setScope({ ...data.filters, service: watch.name, q: '' });
                      serviceInput.current?.focus();
                    }}>View service</Button>}
                </div>
              </Alert>
            )}

            <Metrics data={data} />
            {quality.expected > 0 && <ErrorTrend key={JSON.stringify(data.filters)} days={data.daily} />}
            {data.services.length > 0 && <ServiceTable services={data.services} watch={watch?.name} />}
            <details className="px-1 text-sm text-muted-foreground">
              <summary className="w-fit cursor-pointer">Data coverage · {quality.observed} of {quality.expected} records</summary>
              <p className="mt-2 leading-relaxed">
                This view has {quality.expected - quality.observed} missing records, {quality.missingLatency} unavailable latency values, and {quality.missingCost} unavailable cost values.
                Across the source, {quality.duplicates} exact {quality.duplicates === 1 ? 'duplicate' : 'duplicates'}, {quality.conflicts} conflicting {quality.conflicts === 1 ? 'record' : 'records'}, and {quality.invalidRows} invalid rows were excluded.
              </p>
            </details>
          </div>
        )}
      </main>
    </>
  );
}

createRoot(document.getElementById('root')!).render(<Dashboard />);
