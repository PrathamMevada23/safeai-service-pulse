import { Card, CardDescription, CardHeader, CardTitle } from './ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from './ui/table';
import { count, dollars, percent, points, type Service } from '../lib/usage';

export function ServiceTable({ services, watch }: { services: Service[]; watch?: string }) {
  return (
    <Card role="region" aria-labelledby="services-heading" className="min-w-0 gap-3 overflow-hidden pb-0">
      <CardHeader>
        <CardTitle id="services-heading" role="heading" aria-level={2}>Service breakdown</CardTitle>
        <CardDescription>Ordered by failed requests. The 7-day change compares the final seven days with the seven before them.</CardDescription>
      </CardHeader>
      <Table aria-label="Service breakdown">
        <TableHeader className="bg-muted/70">
          <TableRow>
            <TableHead scope="col" className="pl-6">Service / region</TableHead>
            {['Requests', 'Failed', 'Error rate', '7-day change', 'Median daily p95', 'Spend'].map(label => (
              <TableHead key={label} scope="col" className="px-3 text-right last:pr-6">{label}</TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody className="tabular-nums">
          {services.map(service => {
            const change = service.comparison?.change;
            return (
              <TableRow key={service.name} className={service.name === watch ? 'bg-amber-50/80 hover:bg-amber-50' : undefined}>
                <th scope="row" className="py-2.5 pl-6 pr-3 text-left font-medium">
                  {service.name}
                  <span className="block text-xs font-normal text-muted-foreground">{service.regions.join(', ')}</span>
                </th>
                <TableCell className="px-3 text-right">{service.coverage.observed ? count(service.requests) : '—'}</TableCell>
                <TableCell className="px-3 text-right">{service.coverage.observed ? count(service.errors) : '—'}</TableCell>
                <TableCell className="px-3 text-right">{percent(service.errorRate)}</TableCell>
                <TableCell
                  className={`px-3 text-right ${change !== undefined && change >= .005 ? 'font-semibold text-amber-800' : ''}`}
                  title={change === undefined ? 'Requires two complete weeks with traffic.' : undefined}
                >
                  {change === undefined ? '—' : points(change)}
                </TableCell>
                <TableCell className="px-3 text-right">{service.medianP95Ms === null ? '—' : `${count(service.medianP95Ms)} ms`}</TableCell>
                <TableCell
                  className="px-3 pr-6 text-right"
                  title={service.costSamples < service.coverage.observed ? 'Some spend values are unavailable.' : undefined}
                >
                  {dollars(service.costUsd)}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </Card>
  );
}
