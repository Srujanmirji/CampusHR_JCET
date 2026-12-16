import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Scale } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { apiRequest } from '@/services/api';

interface FairnessResponse {
  data: {
    windowDays: number;
    departmentAverage: number;
    totalSubstitutions: number;
    records: Array<{
      employeeId: string;
      employeeCode: string;
      name: string;
      departmentCode: string;
      designation: string;
      substitutionCount: number;
      totalPeriodsCovered: number;
      lastCoveredDate: string | null;
      fairnessStatus: 'HIGH_LOAD' | 'BALANCED' | 'AVAILABLE';
    }>;
  };
}

const FAIRNESS_BADGE = {
  AVAILABLE:
    'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300',
  BALANCED: 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300',
  HIGH_LOAD:
    'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300',
} as const;

const FAIRNESS_LABEL = {
  AVAILABLE: 'Available (0)',
  BALANCED: 'Balanced',
  HIGH_LOAD: 'High Load',
} as const;

export function SubstitutionFairnessPanel() {
  const [days, setDays] = useState<30 | 90>(30);

  const query = useQuery({
    queryKey: ['substitution', 'fairness', days],
    queryFn: async () =>
      (await apiRequest(`/substitution/fairness?days=${days}`)) as FairnessResponse,
  });

  const data = query.data?.data;

  return (
    <section className="flex flex-col gap-4 rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-semibold">
            <Scale className="size-4 text-primary" />
            Substitution Fairness & Equity Tracker
          </h3>
          <p className="text-xs text-muted-foreground">
            Track cover load across faculty so the same staff are not repeatedly
            overloaded.
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            type="button"
            size="sm"
            variant={days === 30 ? 'default' : 'outline'}
            onClick={() => setDays(30)}
          >
            Last 30 days
          </Button>
          <Button
            type="button"
            size="sm"
            variant={days === 90 ? 'default' : 'outline'}
            onClick={() => setDays(90)}
          >
            Last 90 days
          </Button>
        </div>
      </div>

      {query.isLoading ? (
        <Skeleton className="h-32 w-full rounded-lg" />
      ) : query.isError || !data ? (
        <p role="alert" className="text-xs text-destructive">
          Could not load fairness metrics.
        </p>
      ) : (
        <>
          <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
            <span>
              Total substitutions:{' '}
              <strong className="text-foreground">
                {data.totalSubstitutions}
              </strong>
            </span>
            <span>
              Average per faculty:{' '}
              <strong className="text-foreground">
                {data.departmentAverage}
              </strong>
            </span>
          </div>
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full text-left text-sm">
              <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 font-medium">Faculty</th>
                  <th className="px-3 py-2 font-medium">Dept</th>
                  <th className="px-3 py-2 font-medium">Substitutions</th>
                  <th className="px-3 py-2 font-medium">Periods</th>
                  <th className="px-3 py-2 font-medium">Last Covered</th>
                  <th className="px-3 py-2 font-medium">Equity</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {data.records.map((row) => (
                  <tr key={row.employeeId} className="hover:bg-muted/20">
                    <td className="px-3 py-2 font-medium">
                      {row.name}{' '}
                      <span className="font-mono text-xs text-muted-foreground">
                        ({row.employeeCode})
                      </span>
                    </td>
                    <td className="px-3 py-2">{row.departmentCode}</td>
                    <td className="px-3 py-2">{row.substitutionCount}</td>
                    <td className="px-3 py-2">{row.totalPeriodsCovered}</td>
                    <td className="px-3 py-2 text-xs text-muted-foreground">
                      {row.lastCoveredDate ?? '—'}
                    </td>
                    <td className="px-3 py-2">
                      <Badge
                        variant="secondary"
                        className={FAIRNESS_BADGE[row.fairnessStatus]}
                      >
                        {FAIRNESS_LABEL[row.fairnessStatus]}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
