import { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { EmptyState } from '@/components/shared/EmptyState';
import { PageHeader } from '@/components/shared/PageHeader';
import { PageTransition } from '@/components/shared/PageTransition';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useScope } from '@/features/auth/hooks/useCan';
import { useSession } from '@/features/auth/hooks/useSession';
import { campusToday, showDate } from '@/features/employees/utils/dates';
import {
  APPROVERS,
  listExits,
  type Exit,
  type ExitFilters,
} from '../api/exits';
import { ExitDetailSheet } from '../components/ExitDetailSheet';
import { ExitFormDialog } from '../components/ExitFormDialog';
import { ExitStatusBadge } from '../components/ExitStatusBadge';

const PAGE_SIZE = 25;
const VIEWS = { open: 'Open', closed: 'Closed' } as const;

/** The next thing an open exit is waiting for. */
function nextStep(exit: Exit) {
  if (exit.status === 'PENDING') return `With ${APPROVERS[exit.approver]}`;
  if (exit.status !== 'APPROVED') return '';
  const dues = `No dues: ${exit.clearedSections} of ${exit.totalSections}`;
  return exit.lastWorkingDay < campusToday()
    ? `${dues}. Last day has passed`
    : dues;
}

export default function ExitsPage() {
  const scopeOf = useScope();
  const session = useSession();
  const employeeId =
    session.status === 'signedIn' ? session.user.employeeId : null;
  const [searchParams, setSearchParams] = useSearchParams();
  const openId = searchParams.get('exit');
  const [view, setView] = useState<ExitFilters['view']>('open');
  const [page, setPage] = useState(1);
  const [isResigning, setIsResigning] = useState(false);

  const filters = { view, page, pageSize: PAGE_SIZE };
  const exits = useQuery({
    queryKey: ['exits', 'list', filters],
    queryFn: () => listExits(filters),
    placeholderData: keepPreviousData,
  });
  const rows = exits.data?.data ?? [];
  const total = exits.data?.meta.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const isOwnOnly = scopeOf('exit.read') === 'own';
  const canManage = scopeOf('exit.manage') !== undefined;
  const hasOpenExit =
    view === 'open' && rows.some((exit) => exit.employee.id === employeeId);
  const canResign =
    scopeOf('exit.request') !== undefined && employeeId && !hasOpenExit;

  const show = (id: string | null) => {
    const next = new URLSearchParams(searchParams);
    if (id) next.set('exit', id);
    else next.delete('exit');
    setSearchParams(next, { replace: !id });
  };

  return (
    <PageTransition>
      <PageHeader
        title={isOwnOnly ? 'My exit' : 'Exits'}
        description={
          isOwnOnly
            ? 'Submit your resignation and see where it stands.'
            : 'People leaving JCET, from notice to their last letters.'
        }
        action={
          canResign || canManage ? (
            <div className="flex flex-wrap gap-2">
              {canResign && (
                <Button
                  variant={isOwnOnly ? 'default' : 'outline'}
                  onClick={() => setIsResigning(true)}
                >
                  Submit my resignation
                </Button>
              )}
              {canManage && (
                <Button asChild>
                  <Link to="/employees">Choose who is leaving</Link>
                </Button>
              )}
            </div>
          ) : undefined
        }
      />
      {canManage && (
        <p className="mb-4 text-sm text-muted-foreground">
          To record an exit, open the person’s profile under Employees and
          choose “Record exit”.
        </p>
      )}

      <div role="group" aria-label="Show exits" className="mb-4 flex gap-2">
        {(['open', 'closed'] as const).map((name) => (
          <Button
            key={name}
            variant={view === name ? 'secondary' : 'ghost'}
            aria-pressed={view === name}
            onClick={() => {
              setView(name);
              setPage(1);
            }}
          >
            {VIEWS[name]}
          </Button>
        ))}
      </div>

      <div className="overflow-hidden rounded-xl border bg-card shadow-xs">
        {exits.isPending ? (
          <div
            role="status"
            aria-label="Loading exits"
            className="flex flex-col gap-3 p-4"
          >
            {Array.from({ length: 4 }, (_, index) => (
              <Skeleton key={index} className="h-14 w-full" />
            ))}
          </div>
        ) : exits.isError ? (
          <div className="p-8">
            <EmptyState
              title="Couldn’t load exits"
              description={exits.error.message}
              actionLabel="Try again"
              onAction={() => void exits.refetch()}
            />
          </div>
        ) : rows.length === 0 ? (
          <div className="p-8">
            <EmptyState
              title={view === 'open' ? 'No open exits' : 'No closed exits'}
              description={
                view === 'closed'
                  ? 'Completed, rejected and withdrawn exits appear here.'
                  : isOwnOnly
                    ? 'You have not submitted a resignation.'
                    : 'Nobody is leaving at the moment.'
              }
            />
          </div>
        ) : (
          <ul className="divide-y" aria-busy={exits.isPlaceholderData}>
            {rows.map((exit) => (
              <li key={exit.id}>
                <button
                  type="button"
                  onClick={() => show(exit.id)}
                  className="grid w-full gap-x-4 gap-y-2 px-4 py-3 text-left transition-colors outline-none hover:bg-muted/40 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1.5fr)] sm:items-center"
                >
                  <span className="min-w-0">
                    <span className="block font-semibold">
                      {exit.employee.firstName} {exit.employee.lastName}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      <span className="font-mono">
                        {exit.employee.employeeCode}
                      </span>{' '}
                      · {exit.employee.department.name}
                    </span>
                  </span>
                  <span className="text-sm">
                    <span className="mr-1 text-xs text-muted-foreground sm:mr-0 sm:block">
                      Last working day
                    </span>
                    <span className="tabular-nums">
                      {showDate(exit.lastWorkingDay)}
                    </span>
                  </span>
                  <span className="flex flex-wrap items-center gap-2 sm:flex-col sm:items-start sm:gap-1">
                    <ExitStatusBadge exit={exit} />
                    <span className="text-xs text-muted-foreground">
                      {nextStep(exit)}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {total > 0 && (
          <div className="flex items-center justify-between border-t px-4 py-3 text-sm text-muted-foreground">
            <span role="status">
              {total} {total === 1 ? 'exit' : 'exits'}
              {pages > 1 && ` · page ${page} of ${pages}`}
            </span>
            {pages > 1 && (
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
            )}
          </div>
        )}
      </div>

      {isResigning && (
        <ExitFormDialog
          form={{ mode: 'resign' }}
          onClose={() => setIsResigning(false)}
          onSaved={show}
        />
      )}
      {openId && (
        <ExitDetailSheet key={openId} id={openId} onClose={() => show(null)} />
      )}
    </PageTransition>
  );
}
