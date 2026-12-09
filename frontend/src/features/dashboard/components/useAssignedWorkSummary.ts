import { useQuery } from '@tanstack/react-query';
import { useCan } from '@/features/auth/hooks/useCan';
import { fetchWorkAssignments } from '@/features/work-assignments/api/workAssignments';

export function useAssignedWorkSummary() {
  const can = useCan();
  const { data, isPending, isError } = useQuery({
    queryKey: ['work-assignments', 'own-summary'],
    queryFn: () =>
      fetchWorkAssignments({ view: 'assigned-to-me', pageSize: 1 }),
    enabled: can('work_assignment.read'),
  });

  return {
    count: data ? data.metrics.assigned + data.metrics.inProgress : undefined,
    isPending,
    isError,
  };
}
