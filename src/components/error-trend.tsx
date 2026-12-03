import { useRef, useState, type KeyboardEvent } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card';
import { count, percent, shortDate, type Day } from '../lib/usage';

function describe(day: Day) {
  const traffic = day.errorRate === null
    ? (day.observed ? 'No requests recorded' : 'No data recorded')
    : `${percent(day.errorRate)} error rate · ${count(day.errors)} of ${count(day.requests)} requests failed`;
  const coverage = day.observed < day.expected
    ? ` · ${day.observed} of ${day.expected} service-region records · Missing data for ${day.missingServices.join(', ')}`
    : '';
  return `${shortDate(day.date)} · ${traffic}${coverage}`;
}

export function ErrorTrend({ days }: { days: Day[] }) {
  const [selected, setSelected] = useState(days.length - 1);
  const bars = useRef<(HTMLButtonElement | null)[]>([]);
  const maximum = Math.max(.0025, ...days.map(day => day.errorRate ?? 0));
  const step = maximum <= .025 ? .0025 : .01;
  const scale = Math.ceil(maximum / step) * step;
  const dateIndices = new Set([0, Math.floor((days.length - 1) / 2), days.length - 1]);

  function navigate(event: KeyboardEvent, index: number) {
    const keys: Record<string, number> = {
      ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: days.length - 1,
    };
    if (!Object.hasOwn(keys, event.key)) return;
    event.preventDefault();
    const next = Math.max(0, Math.min(days.length - 1, keys[event.key]));
    setSelected(next);
    bars.current[next]?.focus();
  }

  return (
    <Card role="region" aria-labelledby="trend-heading" className="panel gap-4 py-4 sm:py-5">
      <CardHeader className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1">
          <CardTitle id="trend-heading" role="heading" aria-level={2}>Daily error rate</CardTitle>
          <CardDescription>Failed requests as a share of observed traffic.</CardDescription>
        </div>
        {days.some(day => day.observed < day.expected) && (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <span className="coverage-key" aria-hidden="true" />
            Partial coverage
          </div>
        )}
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3">
          <div className="chart-axis flex -translate-y-2 flex-col justify-between text-right text-xs tabular-nums text-muted-foreground" aria-hidden="true">
            {[1, .75, .5, .25, 0].map(share => <span key={share}>{Number((scale * share * 100).toFixed(2))}%</span>)}
          </div>
          <div className="chart-plot" role="group" aria-label="Daily error rates. Use the left and right arrow keys to change day.">
            {days.map((day, index) => (
              <button
                key={day.date} type="button" className="chart-bar"
                ref={element => { bars.current[index] = element; }}
                data-partial={day.observed < day.expected || undefined}
                data-missing={day.errorRate === null || undefined}
                title={describe(day)} aria-label={describe(day)}
                aria-pressed={selected === index} tabIndex={selected === index ? 0 : -1}
                onClick={() => setSelected(index)} onKeyDown={event => navigate(event, index)}
              >
                <span style={{ height: `${(day.errorRate ?? 0) / scale * 100}%` }} />
              </button>
            ))}
          </div>
          <div className="col-start-2 flex justify-between pt-2 text-xs text-muted-foreground">
            {[...dateIndices].map(index => <span key={days[index].date}>{shortDate(days[index].date)}</span>)}
          </div>
        </div>
        <p className="mt-3 border-t pt-2.5 text-sm tabular-nums text-muted-foreground" aria-live="polite">{describe(days[selected])}</p>
      </CardContent>
    </Card>
  );
}
