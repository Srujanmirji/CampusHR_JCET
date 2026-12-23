import { useState } from 'react';
import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { EmptyState } from '@/components/shared/EmptyState';
import { SectionHeader } from '@/components/shared/PageHeader';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Field, FieldLabel } from '@/components/ui/field';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { fetchAcademicYears } from '@/features/academic-calendar/api/academicCalendar';
import { useScope } from '@/features/auth/hooks/useCan';
import {
  errorMessage,
  formatDate,
  listAppraisals,
  STATUS_LABELS,
  type AppraisalRow,
  type AppraisalStatus,
} from '../api/appraisals';
import { AppraisalStatusBadge } from './AppraisalStatusBadge';
import { ReviewDialog } from './ReviewDialog';

const ALL = 'ALL';
const PAGE_SIZE = 25;

export function TeamAppraisals({ onOpen }: { onOpen: (id: string) => void }) {
  const queryClient = useQueryClient();
  const reviewScope = useScope()('appraisal.review');
  const isPrincipal = reviewScope === 'all';
  const isHod = reviewScope === 'department';
  // Reviewers land on what is waiting for them.
  const [status, setStatus] = useState<string>(
    isPrincipal ? 'PENDING_PRINCIPAL' : isHod ? 'PENDING_HOD' : ALL,
  );
  const [yearId, setYearId] = useState(ALL);
  const [page, setPage] = useState(1);
  const [reviewing, setReviewing] = useState<AppraisalRow | null>(null);
  const filters = {
    view: 'team' as const,
    academicYearId: yearId === ALL ? undefined : yearId,
    status: status === ALL ? undefined : (status as AppraisalStatus),
    page,
    pageSize: PAGE_SIZE,
  };
  const team = useQuery({
    queryKey: ['appraisals', 'team', filters],
    queryFn: () => listAppraisals(filters),
    placeholderData: keepPreviousData,
  });
  const years = useQuery({
    queryKey: ['academic-years'],
    queryFn: fetchAcademicYears,
  });
  const meta = team.data?.meta;
  const pages = meta ? Math.ceil(meta.total / PAGE_SIZE) : 1;
  const filtered = status !== ALL || yearId !== ALL;

  /** What the review button does here; the server decides again. */
  function reviewLabel(row: AppraisalRow) {
    if (row.status === 'DRAFT' || !reviewScope) return null;
    if (row.status === 'PENDING_HOD') return 'Review';
    if (isPrincipal) return row.status === 'FINAL' ? 'Open review' : 'Review';
    return row.reviewedByMe ? 'Open review' : null;
  }

  return (
    <section className="flex flex-col gap-3">
      <SectionHeader
        title={isHod ? 'Department appraisals' : 'Staff appraisals'}
      />
      <div className="grid gap-4 sm:grid-cols-2 lg:max-w-2xl">
        <Filter
          id="appraisal-filter-year"
          label="Academic year"
          value={yearId}
          all="All years"
          options={(years.data ?? []).map((year) => [year.id, year.name])}
          onChange={(value) => {
            setYearId(value);
            setPage(1);
          }}
        />
        <Filter
          id="appraisal-filter-status"
          label="Status"
          value={status}
          all="All"
          options={Object.entries(STATUS_LABELS)}
          onChange={(value) => {
            setStatus(value);
            setPage(1);
          }}
        />
      </div>
      <p role="status" className="text-muted-foreground tabular-nums">
        {meta?.notStarted != null
          ? `${meta.notStarted} ${meta.notStarted === 1 ? 'teacher has' : 'teachers have'} not started for this year.`
          : 'Choose a year to see how many have not started.'}
      </p>
      {team.isPending ? (
        <div role="status">
          <span className="sr-only">Loading appraisals…</span>
          <Skeleton className="h-56 w-full" />
        </div>
      ) : team.isError ? (
        <div role="alert">
          <EmptyState
            title="Appraisals could not be loaded"
            description={errorMessage(team.error)}
            actionLabel="Try again"
            onAction={() => void team.refetch()}
          />
        </div>
      ) : team.data.data.length === 0 ? (
        <EmptyState
          title={
            filtered ? 'No appraisals match these filters' : 'No appraisals yet'
          }
          description={
            filtered
              ? 'Show all to see every appraisal.'
              : 'They appear here once teachers start them.'
          }
          actionLabel={filtered ? 'Show all' : undefined}
          onAction={() => {
            setStatus(ALL);
            setYearId(ALL);
            setPage(1);
          }}
        />
      ) : (
        <Card className="py-0">
          <ul className="divide-y">
            {team.data.data.map((row) => {
              const action = reviewLabel(row);
              return (
                <li
                  key={row.id}
                  className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 flex-col items-start gap-1 wrap-break-word">
                    <h3 className="text-base font-medium">
                      {row.employee.name}
                    </h3>
                    <p className="text-muted-foreground">
                      {row.employee.designation}, {row.employee.department.code}{' '}
                      · {row.year.name}
                      {row.status !== 'DRAFT' &&
                        row.submittedAt &&
                        ` · Submitted ${formatDate(row.submittedAt)}`}
                    </p>
                    <AppraisalStatusBadge row={row} />
                  </div>
                  {row.status !== 'DRAFT' && (
                    <div className="flex flex-wrap gap-2">
                      {!action && (
                        <Button
                          variant="outline"
                          aria-label={`View ${row.employee.name}, ${row.year.name}`}
                          onClick={() => onOpen(row.id)}
                        >
                          View
                        </Button>
                      )}
                      {action && (
                        <Button
                          variant={action === 'Review' ? 'default' : 'outline'}
                          aria-label={`${action} ${row.employee.name}, ${row.year.name}`}
                          onClick={() => setReviewing(row)}
                        >
                          {action}
                        </Button>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          {pages > 1 && (
            <div className="flex items-center justify-between border-t px-4 py-3 text-muted-foreground">
              <span role="status">
                {meta?.total} appraisals · page {page} of {pages}
              </span>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="icon"
                  aria-label="Previous page"
                  disabled={page <= 1}
                  onClick={() => setPage(page - 1)}
                >
                  <ChevronLeft />
                </Button>
                <Button
                  variant="outline"
                  size="icon"
                  aria-label="Next page"
                  disabled={page >= pages}
                  onClick={() => setPage(page + 1)}
                >
                  <ChevronRight />
                </Button>
              </div>
            </div>
          )}
        </Card>
      )}
      {reviewing && (
        <ReviewDialog
          row={reviewing}
          isPrincipal={isPrincipal}
          onDone={() => {
            setReviewing(null);
            void queryClient.invalidateQueries({ queryKey: ['appraisals'] });
          }}
          onClose={() => setReviewing(null)}
        />
      )}
    </section>
  );
}

function Filter({
  id,
  label,
  value,
  all,
  options,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  all: string;
  options: [string, string][];
  onChange: (value: string) => void;
}) {
  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id={id}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>{all}</SelectItem>
          {options.map(([option, text]) => (
            <SelectItem key={option} value={option}>
              {text}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}
