import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { LoaderCircle, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { EmptyState } from '@/components/shared/EmptyState';
import { SectionHeader } from '@/components/shared/PageHeader';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { FieldError } from '@/components/ui/field';
import { Skeleton } from '@/components/ui/skeleton';
import { useScope } from '@/features/auth/hooks/useCan';
import { useSession } from '@/features/auth/hooks/useSession';
import { ApiError } from '@/services/api';
import {
  listTrainings,
  removeTraining,
  TRAINING_MODES,
  type Training,
} from '../api/training';
import { AddTrainingDialog } from './AddTrainingDialog';

const dateFormat = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

function details(training: Training) {
  const unit = training.durationUnit === 'DAYS' ? 'day' : 'hour';
  return [
    dateFormat.formatRange(
      new Date(training.startDate),
      new Date(training.endDate),
    ),
    `${training.duration} ${unit}${training.duration === 1 ? '' : 's'}`,
    TRAINING_MODES[training.mode],
  ].join(' · ');
}

/** One person's training. Used on the Training page and the staff profile. */
export function TrainingRecords({ employeeId }: { employeeId: string }) {
  const session = useSession();
  const scope = useScope()('academic_record.manage');
  const isSelf =
    session.status === 'signedIn' && session.user.employeeId === employeeId;
  const canEdit = scope === 'all' || (scope !== undefined && isSelf);

  const queryClient = useQueryClient();
  const queryKey = ['academic-records', employeeId];
  const query = useQuery({
    queryKey,
    queryFn: () => listTrainings(employeeId),
  });
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<Training | null>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const refresh = () => queryClient.invalidateQueries({ queryKey });

  const remove = useMutation({
    mutationFn: (id: string) => removeTraining(employeeId, id),
    onSuccess: async () => {
      await refresh();
      setRemoving(null);
      toast.success('Training removed.');
    },
  });

  return (
    <section className="flex flex-col gap-3">
      <SectionHeader
        title="Training records"
        action={
          canEdit && (
            <Button ref={addButton} onClick={() => setAdding(true)}>
              <Plus />
              Add training
            </Button>
          )
        }
      />

      {query.isPending ? (
        <div role="status">
          <span className="sr-only">Loading training records…</span>
          <Skeleton className="h-40 w-full" />
        </div>
      ) : query.isError ? (
        <div role="alert">
          <EmptyState
            title="Training records could not be loaded"
            description={
              query.error instanceof ApiError
                ? query.error.message
                : 'Something went wrong. Try again.'
            }
            actionLabel="Try again"
            onAction={() => void query.refetch()}
          />
        </div>
      ) : query.data.length === 0 ? (
        <EmptyState
          title="No training recorded yet"
          description={
            canEdit
              ? 'Add a course or workshop after it has finished.'
              : 'Nothing has been added for this person.'
          }
        />
      ) : (
        <Card className="py-0">
          <ul className="divide-y">
            {query.data.map((training) => (
              <li
                key={training.id}
                className="flex items-start justify-between gap-3 px-4 py-3.5"
              >
                <div className="flex min-w-0 flex-col gap-1 wrap-break-word">
                  <h3 className="text-base font-medium">{training.title}</h3>
                  <p>{training.organiser}</p>
                  <p className="text-muted-foreground tabular-nums">
                    {details(training)}
                  </p>
                  {training.certificateNumber && (
                    <p className="text-muted-foreground">
                      Certificate no. {training.certificateNumber}
                    </p>
                  )}
                </div>
                {canEdit && (
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Remove ${training.title}`}
                    onClick={() => {
                      remove.reset();
                      setRemoving(training);
                    }}
                  >
                    <Trash2 />
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}

      {adding && (
        <AddTrainingDialog
          employeeId={employeeId}
          onSaved={refresh}
          onClose={() => setAdding(false)}
        />
      )}

      <Dialog
        open={removing !== null}
        onOpenChange={(open) => {
          if (!open && !remove.isPending) setRemoving(null);
        }}
      >
        <DialogContent
          className="sm:max-w-md"
          onCloseAutoFocus={(event) => {
            // The Remove button that opened this is gone once the row is.
            if (!remove.isSuccess) return;
            event.preventDefault();
            addButton.current?.focus();
          }}
        >
          <DialogHeader>
            <DialogTitle>Remove this training?</DialogTitle>
            <DialogDescription className="wrap-break-word">
              “{removing?.title}” will be deleted from the staff record. This
              cannot be undone.
            </DialogDescription>
          </DialogHeader>
          {remove.isError && (
            <FieldError>
              {remove.error instanceof ApiError
                ? remove.error.message
                : 'Could not remove it. Try again.'}
            </FieldError>
          )}
          <DialogFooter>
            <Button
              variant="outline"
              disabled={remove.isPending}
              onClick={() => setRemoving(null)}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={remove.isPending}
              onClick={() => removing && remove.mutate(removing.id)}
            >
              {remove.isPending && <LoaderCircle className="animate-spin" />}
              Remove training
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
