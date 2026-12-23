import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { SectionHeader } from '@/components/shared/PageHeader';
import { StatusBadge, type Status } from '@/components/shared/StatusBadge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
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

const FAIRNESS_STATUS: Record<'AVAILABLE' | 'BALANCED' | 'HIGH_LOAD', Status> =
  {
    AVAILABLE: 'Available',
    BALANCED: 'Normal',
    HIGH_LOAD: 'Near Limit',
  };

const FAIRNESS_LABEL = {
  AVAILABLE: 'Available',
  BALANCED: 'Balanced',
  HIGH_LOAD: 'High load',
} as const;

export function SubstitutionFairnessPanel() {
  const [days, setDays] = useState<30 | 90>(30);

  const query = useQuery({
    queryKey: ['substitution', 'fairness', days],
    queryFn: async () =>
      (await apiRequest(
        `/substitution/fairness?days=${days}`,
      )) as FairnessResponse,
  });

  const data = query.data?.data;

  return (
    <section className="flex flex-col gap-3">
      <SectionHeader
        title="Substitution fairness"
        description="Cover load across faculty over the selected window."
        action={
          <div className="flex gap-2">
            <Button
              type="button"
              size="sm"
              variant={days === 30 ? 'default' : 'outline'}
              onClick={() => setDays(30)}
            >
              30 days
            </Button>
            <Button
              type="button"
              size="sm"
              variant={days === 90 ? 'default' : 'outline'}
              onClick={() => setDays(90)}
            >
              90 days
            </Button>
          </div>
        }
      />

      {query.isLoading ? (
        <Skeleton className="h-32 w-full rounded-lg" />
      ) : query.isError || !data ? (
        <p role="alert" className="text-xs text-destructive">
          Could not load fairness metrics.
        </p>
      ) : (
        <Card className="overflow-hidden py-0">
          <div className="flex flex-wrap gap-6 border-b px-4 py-3 text-xs text-muted-foreground tabular-nums">
            <span>
              Total covers:{' '}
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
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">Faculty</th>
                  <th className="px-4 py-3 font-medium">Dept</th>
                  <th className="px-4 py-3 text-right font-medium">Covers</th>
                  <th className="px-4 py-3 text-right font-medium">Periods</th>
                  <th className="px-4 py-3 font-medium">Last covered</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y tabular-nums">
                {data.records.map((row) => (
                  <tr key={row.employeeId} className="hover:bg-muted/30">
                    <td className="px-4 py-3 font-medium">
                      {row.name}{' '}
                      <span className="font-mono text-xs text-muted-foreground">
                        {row.employeeCode}
                      </span>
                    </td>
                    <td className="px-4 py-3">{row.departmentCode}</td>
                    <td className="px-4 py-3 text-right">
                      {row.substitutionCount}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {row.totalPeriodsCovered}
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">
                      {row.lastCoveredDate ?? '—'}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge
                        status={FAIRNESS_STATUS[row.fairnessStatus]}
                        label={FAIRNESS_LABEL[row.fairnessStatus]}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </section>
  );
}
