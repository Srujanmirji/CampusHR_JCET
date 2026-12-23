import { StatusBadge, type Status } from '@/components/shared/StatusBadge';
import type { Exit } from '../api/exits';

const LOOKS: Record<Exit['status'], [Status, string]> = {
  PENDING: ['Pending', 'Waiting for approval'],
  APPROVED: ['Approved', 'Approved'],
  REJECTED: ['Rejected', 'Not approved'],
  WITHDRAWN: ['Cancelled', 'Withdrawn'],
  COMPLETED: ['Inactive', 'Completed'],
};

export function ExitStatusBadge({
  exit,
}: {
  exit: Pick<Exit, 'status' | 'isCancelled'>;
}) {
  const [status, label] = LOOKS[exit.status];
  return (
    <StatusBadge
      status={status}
      label={exit.isCancelled ? 'Cancelled' : label}
    />
  );
}
