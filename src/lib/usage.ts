export type Bounds = { from: string; to: string };
export type Filters = Bounds & { service: string; q: string };

export type Totals = {
  requests: number;
  errors: number;
  errorRate: number | null;
  costUsd: number | null;
  costSamples: number;
};

export type Day = Totals & {
  date: string;
  observed: number;
  expected: number;
  missingServices: string[];
};

type Comparison = { priorRate: number; currentRate: number; change: number };

export type Service = Totals & {
  name: string;
  regions: string[];
  coverage: { observed: number; expected: number };
  medianP95Ms: number | null;
  comparison: Comparison | null;
};

export type Usage = {
  bounds: Bounds;
  filters: Filters;
  availableServices: string[];
  summary: Totals;
  quality: {
    observed: number;
    expected: number;
    missingLatency: number;
    missingCost: number;
    duplicates: number;
    conflicts: number;
    invalidRows: number;
  };
  services: Service[];
  daily: Day[];
  watch: (Service & { comparison: Comparison }) | null;
};

const countFormat = new Intl.NumberFormat('en-US');
const usdFormat = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const dateFormat = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const fullDateFormat = new Intl.DateTimeFormat('en-US', {
  month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC',
});

export const count = (value: number) => countFormat.format(value);
export const dollars = (value: number | null) => value === null ? '—' : usdFormat.format(value);
export const percent = (value: number | null) => value === null ? '—' : `${(value * 100).toFixed(2)}%`;
export const shortDate = (value: string) => dateFormat.format(new Date(value));
export const fullDate = (value: string) => fullDateFormat.format(new Date(value));

export function points(value: number) {
  const rounded = Number((value * 100).toFixed(2));
  return `${rounded > 0 ? '+' : ''}${rounded.toFixed(2)} pp`;
}
