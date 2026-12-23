import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { listLeaveTypes } from '../api/leave';

/** Chooses one of the college's leave types by its code. */
export function LeaveTypeSelect({
  id,
  value,
  onChange,
}: {
  id: string;
  value: string;
  onChange: (code: string) => void;
}) {
  const types = useQuery({
    queryKey: ['leave', 'types'],
    queryFn: listLeaveTypes,
  });

  if (types.isError) {
    return (
      <div role="alert" className="flex flex-col items-start gap-1">
        <span className="text-destructive">Couldn’t load leave types.</span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void types.refetch()}
        >
          Try again
        </Button>
      </div>
    );
  }

  return (
    <Select value={value} onValueChange={onChange} disabled={!types.data}>
      <SelectTrigger id={id} className="min-h-11 min-w-0">
        <SelectValue placeholder="Loading…">
          {types.data ? value : 'Loading…'}
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        {types.data
          ?.filter((type) => type.active)
          .map((type) => (
            <SelectItem key={type.code} value={type.code}>
              {type.code} ({type.name})
            </SelectItem>
          ))}
      </SelectContent>
    </Select>
  );
}
