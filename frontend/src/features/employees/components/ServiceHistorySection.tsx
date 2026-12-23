import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiError } from '@/services/api';
import {
  EMPLOYMENT_TYPES,
  getServiceHistory,
  type Employee,
  type ServiceEvent,
} from '../api/employees';
import { showDate } from '../utils/dates';
import {
  ServiceHistoryDialog,
  type HistoryAction,
} from './ServiceHistoryDialog';

const KINDS: Record<ServiceEvent['kind'], string> = {
  PAST: 'Earlier post',
  JOINED: 'Joined',
  OPENING: 'Post when records began',
  CHANGED: 'New posting',
  LEFT: 'Left',
};

/** The posts an employee has held, newest first. */
export function ServiceHistorySection({
  employee,
  canEdit,
}: {
  employee: Employee;
  canEdit: boolean;
}) {
  const [action, setAction] = useState<HistoryAction | null>(null);
  const history = useQuery({
    queryKey: ['employees', 'history', employee.id],
    queryFn: () => getServiceHistory(employee.id),
  });
  const events = history.data ?? [];
  const latest = events.at(-1);
  const isArchived = employee.status === 'ARCHIVED';
  const needsLeavingDate = isArchived && latest?.kind !== 'LEFT';

  return (
    <section
      aria-labelledby="history-heading"
      className="flex flex-col gap-3 border-t pt-4"
    >
      <h3 id="history-heading" className="text-sm font-semibold text-primary">
        Service history
      </h3>
      {history.isPending ? (
        <div role="status" aria-label="Loading service history">
          <Skeleton className="h-16 w-full" />
        </div>
      ) : history.isError ? (
        <p role="alert" className="text-sm text-destructive">
          {history.error instanceof ApiError
            ? history.error.message
            : 'Could not load the service history.'}{' '}
          <Button variant="link" onClick={() => void history.refetch()}>
            Try again
          </Button>
        </p>
      ) : (
        <>
          {events.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {isArchived
                ? 'No history was recorded before this person was archived.'
                : 'No changes recorded yet. The next change of post starts the history.'}
            </p>
          ) : (
            <ol className="flex flex-col divide-y">
              {events.toReversed().map((event) => (
                <li
                  key={event.id}
                  className="flex items-center justify-between gap-4 py-2.5"
                >
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <p className="text-xs text-muted-foreground">
                      <time
                        dateTime={event.effectiveDate}
                        className="font-medium text-foreground tabular-nums"
                      >
                        {showDate(event.effectiveDate)}
                      </time>{' '}
                      · {KINDS[event.kind]}
                    </p>
                    <p className="text-sm">{event.designation.name}</p>
                    <p className="text-sm text-muted-foreground">
                      {event.department.name} ·{' '}
                      {EMPLOYMENT_TYPES[event.employmentType]}
                    </p>
                    {event.orderRef && (
                      <p className="text-xs break-words text-muted-foreground">
                        Order {event.orderRef}
                      </p>
                    )}
                  </div>
                  {canEdit && event.kind === 'PAST' && (
                    <Button
                      variant="ghost"
                      aria-label={`Remove the post from ${showDate(event.effectiveDate)}`}
                      onClick={() => setAction({ type: 'remove', event })}
                    >
                      Remove
                    </Button>
                  )}
                  {canEdit && event === latest && event.kind === 'CHANGED' && (
                    <Button
                      variant="ghost"
                      aria-label={`Correct the posting from ${showDate(event.effectiveDate)}`}
                      onClick={() => setAction({ type: 'correct', event })}
                    >
                      Correct
                    </Button>
                  )}
                  {canEdit && event.kind === 'LEFT' && !event.isFromExit && (
                    <Button
                      variant="ghost"
                      aria-label="Correct the leaving date"
                      onClick={() => setAction({ type: 'correctLeft', event })}
                    >
                      Correct
                    </Button>
                  )}
                </li>
              ))}
            </ol>
          )}
          {canEdit && (
            <div className="flex flex-wrap gap-2">
              {needsLeavingDate && (
                <Button
                  variant="outline"
                  onClick={() => setAction({ type: 'left' })}
                >
                  <Plus />
                  Add leaving date
                </Button>
              )}
              {!(isArchived && events.length === 0) && (
                <Button
                  variant="outline"
                  onClick={() => setAction({ type: 'past' })}
                >
                  <Plus />
                  Add earlier post
                </Button>
              )}
            </div>
          )}
        </>
      )}
      {action && (
        <ServiceHistoryDialog
          employee={employee}
          action={action}
          onClose={() => setAction(null)}
        />
      )}
    </section>
  );
}
