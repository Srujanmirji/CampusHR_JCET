import { StatusBadge } from '@/components/shared/StatusBadge';
import { STATUS_LABELS, type AppraisalRow } from '../api/appraisals';

export function AppraisalStatusBadge({ row }: { row: AppraisalRow }) {
  // A draft that was submitted before has been sent back.
  if (row.status === 'DRAFT' && row.submittedAt)
    return <StatusBadge status="Pending" label="Sent back" />;
  const tone =
    row.status === 'FINAL'
      ? 'Approved'
      : row.status === 'DRAFT'
        ? 'Inactive'
        : 'Pending';
  return <StatusBadge status={tone} label={STATUS_LABELS[row.status]} />;
}
