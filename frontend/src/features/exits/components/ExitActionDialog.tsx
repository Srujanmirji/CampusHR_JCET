import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { LoaderCircle } from 'lucide-react';
import { toast } from 'sonner';
import { WorkflowDialog } from '@/components/shared/WorkflowDialog';
import { Button } from '@/components/ui/button';
import {
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from '@/components/ui/field';
import { Textarea } from '@/components/ui/textarea';
import { showDate } from '@/features/employees/utils/dates';
import { ApiError } from '@/services/api';
import {
  cancelExit,
  completeExit,
  decideExit,
  withdrawExit,
  type ExitDetail,
} from '../api/exits';

export type ExitAction =
  'approve' | 'reject' | 'withdraw' | 'cancel' | 'complete';

const COPY: Record<
  ExitAction,
  {
    title: string;
    description: string;
    submit: string;
    done: string;
    note?: 'optional' | 'required';
  }
> = {
  approve: {
    title: 'Approve this exit?',
    description: 'The no-dues checks can start once it is approved.',
    submit: 'Approve',
    done: 'Exit approved.',
    note: 'optional',
  },
  reject: {
    title: 'Reject this exit?',
    description: 'It closes, and the person stays on the staff.',
    submit: 'Reject',
    done: 'Exit rejected.',
    note: 'required',
  },
  withdraw: {
    title: 'Withdraw this exit?',
    description: 'It closes, and the person stays on the staff.',
    submit: 'Withdraw',
    done: 'Exit withdrawn.',
  },
  cancel: {
    title: 'Cancel this approved exit?',
    description: 'It closes, and the person stays on the staff.',
    submit: 'Cancel exit',
    done: 'Exit cancelled.',
    note: 'required',
  },
  complete: {
    title: 'Complete this exit?',
    description:
      'This archives their record, turns off their CampusHR login and prepares their letters. It can’t be undone.',
    submit: 'Complete exit',
    done: 'Exit completed. The letters are ready.',
  },
};

/** Confirms one step of an exit, with a note where one is needed. */
export function ExitActionDialog({
  exit,
  action,
  onClose,
}: {
  exit: ExitDetail;
  action: ExitAction;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  // As it was when opened: a decision covers only what the person saw.
  const [opened] = useState(exit);
  const [note, setNote] = useState('');
  const [problem, setProblem] = useState('');
  const copy = COPY[action];
  const { employee } = opened;

  const save = useMutation({
    mutationFn: () => {
      const text = note.trim();
      switch (action) {
        case 'approve':
        case 'reject':
          return decideExit(opened.id, {
            decision: action === 'approve' ? 'APPROVED' : 'REJECTED',
            updatedAt: opened.updatedAt,
            note: text || null,
          });
        case 'withdraw':
          return withdrawExit(opened.id);
        case 'cancel':
          return cancelExit(opened.id, text);
        case 'complete':
          return completeExit(opened.id);
      }
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['exits'] });
      if (action === 'complete') {
        void queryClient.invalidateQueries({ queryKey: ['employees'] });
        void queryClient.invalidateQueries({ queryKey: ['departments'] });
      }
      toast.success(copy.done);
      onClose();
    },
    onError: (error) => {
      if (error instanceof ApiError && error.status === 409) {
        void queryClient.invalidateQueries({ queryKey: ['exits'] });
      }
      setProblem(
        error instanceof ApiError
          ? error.code === 'EXIT_CHANGED'
            ? 'This exit changed after you opened it. Close this, check the latest details and try again.'
            : error.message
          : 'Something went wrong. Try again.',
      );
    },
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (copy.note === 'required' && !note.trim()) {
      setProblem('Give a reason.');
      return;
    }
    setProblem('');
    save.mutate();
  };

  return (
    <WorkflowDialog
      busy={save.isPending}
      onDismiss={onClose}
      className="sm:max-w-md"
    >
      <div className="flex flex-col gap-4">
        <DialogHeader>
          <DialogTitle>{copy.title}</DialogTitle>
          <DialogDescription>
            {employee.firstName} {employee.lastName}, last working day{' '}
            {showDate(opened.lastWorkingDay)}. {copy.description}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
          {copy.note && (
            <Field data-invalid={Boolean(problem)}>
              <FieldLabel htmlFor="exit-note">
                {copy.note === 'required' ? 'Reason' : 'Note (optional)'}
              </FieldLabel>
              <Textarea
                id="exit-note"
                maxLength={500}
                value={note}
                aria-describedby="exit-note-hint"
                onChange={(event) => setNote(event.target.value)}
              />
              <FieldDescription id="exit-note-hint">
                {opened.raisedByLeaver
                  ? 'The person leaving can read this.'
                  : 'HR can read this. The person leaving can’t.'}
              </FieldDescription>
            </Field>
          )}
          {problem && <FieldError>{problem}</FieldError>}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={save.isPending}
              onClick={onClose}
            >
              Close
            </Button>
            <Button
              type="submit"
              variant={action === 'approve' ? 'default' : 'destructive'}
              disabled={save.isPending}
            >
              {save.isPending && <LoaderCircle className="animate-spin" />}
              {copy.submit}
            </Button>
          </DialogFooter>
        </form>
      </div>
    </WorkflowDialog>
  );
}
