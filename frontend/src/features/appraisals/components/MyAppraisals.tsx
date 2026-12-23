import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { LoaderCircle, Plus } from 'lucide-react';
import { EmptyState } from '@/components/shared/EmptyState';
import { SectionHeader } from '@/components/shared/PageHeader';
import { WorkflowDialog } from '@/components/shared/WorkflowDialog';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Field, FieldError, FieldLabel } from '@/components/ui/field';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { fetchAcademicYears } from '@/features/academic-calendar/api/academicCalendar';
import {
  errorMessage,
  formatDate,
  listAppraisals,
  startAppraisal,
} from '../api/appraisals';
import { AppraisalStatusBadge } from './AppraisalStatusBadge';

export function MyAppraisals({ onOpen }: { onOpen: (id: string) => void }) {
  const [starting, setStarting] = useState(false);
  const mine = useQuery({
    queryKey: ['appraisals', 'mine'],
    queryFn: () => listAppraisals({ view: 'mine', pageSize: 100 }),
  });
  const rows = mine.data?.data ?? [];

  return (
    <section className="flex flex-col gap-3">
      <SectionHeader
        title="My appraisals"
        action={
          <Button disabled={!mine.data} onClick={() => setStarting(true)}>
            <Plus />
            Start an appraisal
          </Button>
        }
      />
      {mine.isPending ? (
        <div role="status">
          <span className="sr-only">Loading your appraisals…</span>
          <Skeleton className="h-32 w-full" />
        </div>
      ) : mine.isError ? (
        <div role="alert">
          <EmptyState
            title="Your appraisals could not be loaded"
            description={errorMessage(mine.error)}
            actionLabel="Try again"
            onAction={() => void mine.refetch()}
          />
        </div>
      ) : rows.length === 0 ? (
        <EmptyState
          title="No appraisals yet"
          description="Start one when the academic year is over, or close to its end."
        />
      ) : (
        <Card className="py-0">
          <ul className="divide-y">
            {rows.map((row) => (
              <li
                key={row.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5"
              >
                <div className="flex min-w-0 flex-col items-start gap-1.5">
                  <h3 className="text-base font-medium">{row.year.name}</h3>
                  <AppraisalStatusBadge row={row} />
                </div>
                <Button
                  variant="outline"
                  aria-label={`${row.status === 'DRAFT' ? 'Continue' : 'View'} ${row.year.name}`}
                  onClick={() => onOpen(row.id)}
                >
                  {row.status === 'DRAFT' ? 'Continue' : 'View'}
                </Button>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {starting && (
        <StartDialog
          taken={rows.map((row) => row.year.id)}
          onStarted={onOpen}
          onClose={() => setStarting(false)}
        />
      )}
    </section>
  );
}

function StartDialog({
  taken,
  onStarted,
  onClose,
}: {
  taken: string[];
  onStarted: (id: string) => void;
  onClose: () => void;
}) {
  // No default: the current year has often only just begun.
  const [yearId, setYearId] = useState('');
  const [missing, setMissing] = useState(false);
  const years = useQuery({
    queryKey: ['academic-years'],
    queryFn: fetchAcademicYears,
  });
  const start = useMutation({
    mutationFn: startAppraisal,
    onSuccess: (created) => onStarted(created.id),
  });
  const now = new Date().toISOString();
  const choices = (years.data ?? []).filter(
    (year) => year.startDate <= now && !taken.includes(year.id),
  );
  const problem = missing
    ? 'Choose a year.'
    : years.isError
      ? 'The academic years could not be loaded. Close this and try again.'
      : years.data && choices.length === 0
        ? 'There is no other academic year to choose. Ask the HR office to add it.'
        : start.isError
          ? errorMessage(start.error)
          : null;

  return (
    <WorkflowDialog
      busy={start.isPending}
      onDismiss={onClose}
      className="sm:max-w-md"
    >
      <DialogHeader>
        <DialogTitle>Start an appraisal</DialogTitle>
        <DialogDescription>
          Choose the academic year you are reporting on.
        </DialogDescription>
      </DialogHeader>
      <form
        className="mt-5 flex flex-col gap-5"
        onSubmit={(event) => {
          event.preventDefault();
          setMissing(!yearId);
          if (yearId) start.mutate(yearId);
        }}
      >
        <Field data-invalid={Boolean(problem)}>
          <FieldLabel htmlFor="appraisal-year">Academic year</FieldLabel>
          <Select
            value={yearId}
            onValueChange={(value) => {
              setYearId(value);
              setMissing(false);
              start.reset();
            }}
          >
            <SelectTrigger
              id="appraisal-year"
              disabled={choices.length === 0}
              aria-invalid={Boolean(problem)}
              aria-describedby={problem ? 'appraisal-year-error' : undefined}
            >
              <SelectValue
                placeholder={years.isPending ? 'Loading…' : 'Choose a year'}
              />
            </SelectTrigger>
            <SelectContent>
              {choices.map((year) => (
                <SelectItem key={year.id} value={year.id}>
                  {year.name} (ends {formatDate(year.endDate)})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {problem && (
            <FieldError id="appraisal-year-error">{problem}</FieldError>
          )}
        </Field>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            disabled={start.isPending}
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={start.isPending || choices.length === 0}
          >
            {start.isPending && <LoaderCircle className="animate-spin" />}
            Start
          </Button>
        </DialogFooter>
      </form>
    </WorkflowDialog>
  );
}
