# Service Pulse

A morning dashboard for a service operations lead. The supplied October 2026 snapshot opens on all eight services. Start with the reliability alert, then filter the chart and service table to find where to investigate.

[Open the hosted demo](https://pratham-safeai-service-pulse.movinggrackle64.chatgpt.site/).

## Run

With Node.js 20.19 or later on the 20.x line, or 22.12 or later, run this from the repository root.

```sh
npm start
```

Keep the command running and open [http://127.0.0.1:3000](http://127.0.0.1:3000). On the first run, the command installs the locked dependencies from the npm registry and builds the frontend. Set `PORT` to override the default.

Run the two data-handling tests with `npm test`.

## What the lead sees

- **Total requests** gives the scale of traffic and shows how many service-region records were present.
- **Error rate** divides total failed requests by total requests in the filtered window. The service table starts with the largest number of failures to show where the impact is concentrated.
- **Recorded spend** sums available non-negative costs in USD. The summary shows when cost values are unavailable.

The alert shows the service with the largest rise of at least **0.50 percentage points** between the final seven days of the selected range and the seven days before them. Both periods must have coverage for every expected service-region day and must contain traffic. In the supplied snapshot, **search** rose from **0.84% to 2.70% (+1.85 pp)**. Select **View service** to inspect its daily trend.

## Data decisions

The source JSON is unchanged. The dashboard uses **239 of 240 expected service-region records**.

| Source issue | Handling |
| --- | --- |
| Repeated `payments-api` row on October 12 | Count the identical observation once. |
| Conflicting `Payments-API` and `payments-api` rows on October 19 | Trim and lowercase service names. When two rows share a date, service, and region, prefer the unique row with canonical spelling. If equally preferred rows still disagree, omit the observation. The October 19 decision is an assumption about which row belongs to payments. |
| Missing `web-gateway` row on October 19 | Select the amber bar in the daily chart to see **7 of 8 records** and the missing service by name. The service view shows a gap and omits the weekly comparison when the gap falls in either week. |
| Two missing p95 values | Keep their traffic and cost. The table reports the median of the available daily p95 values, a summary of daily measurements. |
| Negative `search` cost on October 9 | Treat it as unknown because the file gives no way to distinguish a credit from a bad value. Keep the row's traffic and latency. |

## API and project layout

`GET /api/usage` returns the filter options, summary, daily series, service breakdown, alert, and coverage. It accepts `service`, inclusive `from` and `to` dates in YYYY-MM-DD format, and a case-insensitive `q` for service names or regions. Invalid dates, reversed ranges, and unknown services return HTTP 400.

Example — `/api/usage?service=search&from=2026-10-24&to=2026-10-30`.

- `server.js` serves the API and browser files with Node's built-in HTTP server.
- `usage.js` owns normalization, aggregation, coverage, and alert logic.
- `src/` contains the React and TypeScript dashboard, styled with Tailwind CSS and shadcn/ui components. Vite builds the browser assets.

## One thing I'd change

I'd ask the data producer for a stable observation identifier and a correction feed. That would let us resolve the October 19 conflict using source provenance and show reviewers exactly which correction replaced a row.
