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
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { campusToday } from '@/features/employees/utils/dates';
import { ApiError } from '@/services/api';
import {
  EXIT_TYPES,
  recordExit,
  submitResignation,
  updateExit,
  type ExitDetail,
  type ExitType,
} from '../api/exits';

export type ExitForm =
  | { mode: 'resign' }
  | { mode: 'record'; employee: { id: string; name: string } }
  | { mode: 'edit'; exit: ExitDetail };

const COPY = {
  resign: {
    title: 'Submit your resignation',
    description:
      'It goes to the person who approves your exit. You can withdraw it until they decide.',
    submit: 'Submit resignation',
    done: 'Resignation submitted.',
  },
  record: {
    title: 'Record an exit',
    description: 'It must be approved before the no-dues checks start.',
    submit: 'Record exit',
    done: 'Exit recorded and sent for approval.',
  },
  edit: {
    title: 'Change dates',
    description: 'The approver is told about every change.',
    submit: 'Save changes',
    done: 'Exit updated.',
  },
} as const;

/** Starts an exit, or lets HR change its dates. */
export function ExitFormDialog({
  form,
  onClose,
  onSaved,
}: {
  form: ExitForm;
  onClose: () => void;
  onSaved?: (id: string) => void;
}) {
  const queryClient = useQueryClient();
  // As it was when opened, so a change made since then is not overwritten.
  const [opened] = useState(form.mode === 'edit' ? form.exit : undefined);
  const [type, setType] = useState('');
  const [noticeDate, setNoticeDate] = useState(
    opened?.noticeDate ?? campusToday(),
  );
  const [lastWorkingDay, setLastWorkingDay] = useState(
    opened?.lastWorkingDay ?? '',
  );
  const [months, setMonths] = useState(
    opened?.noticePeriodMonths?.toString() ?? '',
  );
  const [reason, setReason] = useState('');
  const [problem, setProblem] = useState('');
  const copy = COPY[form.mode];
  const isHr = form.mode !== 'resign';

  const save = useMutation({
    mutationFn: async () => {
      switch (form.mode) {
        case 'resign':
          return submitResignation({ lastWorkingDay, reason: reason.trim() });
        case 'record':
          return recordExit({
            employeeId: form.employee.id,
            type: type as ExitType,
            reason: reason.trim(),
            noticeDate,
            lastWorkingDay,
            noticePeriodMonths: months ? Number(months) : undefined,
          });
        case 'edit':
          await updateExit(form.exit.id, {
            updatedAt: opened!.updatedAt,
            noticeDate,
            lastWorkingDay,
            noticePeriodMonths: months ? Number(months) : null,
          });
          return form.exit.id;
      }
    },
    onSuccess: (id) => {
      void queryClient.invalidateQueries({ queryKey: ['exits'] });
      toast.success(copy.done);
      onClose();
      onSaved?.(id);
    },
    onError: (error) => {
      if (error instanceof ApiError && error.code === 'EXIT_CHANGED') {
        void queryClient.invalidateQueries({ queryKey: ['exits'] });
        setProblem(
          'This exit changed after you opened it. Close this, check the latest dates and try again.',
        );
        return;
      }
      setProblem(
        error instanceof ApiError
          ? error.message
          : 'Something went wrong. Try again.',
      );
    },
  });

  const findProblem = () => {
    if (form.mode === 'record' && !type) return 'Choose the type of exit.';
    if (isHr && !noticeDate) return 'Enter the notice date.';
    if (!lastWorkingDay) return 'Enter the last working day.';
    if (months && !/^(\d|1\d|2[0-4])$/.test(months)) {
      return 'Enter the notice period as whole months, up to 24.';
    }
    if (form.mode !== 'edit' && !reason.trim()) return 'Enter the reason.';
    return '';
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const found = findProblem();
    setProblem(found);
    if (!found) save.mutate();
  };

  return (
    <WorkflowDialog
      busy={save.isPending}
      onDismiss={onClose}
      className="sm:max-w-md"
    >
      <div className="flex flex-col gap-4">
        <DialogHeader>
          <DialogTitle>
            {form.mode === 'record'
              ? `Record an exit for ${form.employee.name}`
              : copy.title}
          </DialogTitle>
          <DialogDescription>
            {opened?.status === 'APPROVED'
              ? 'This exit is approved. Changing it sends it back for approval.'
              : copy.description}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
          {form.mode === 'record' && (
            <Field>
              <FieldLabel htmlFor="exit-type">Type of exit</FieldLabel>
              <Select value={type} onValueChange={setType}>
                <SelectTrigger id="exit-type" className="w-full">
                  <SelectValue placeholder="Choose" />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(EXIT_TYPES).map(([value, label]) => (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          )}
          {isHr && (
            <Field>
              <FieldLabel htmlFor="exit-notice-date">Notice date</FieldLabel>
              <Input
                id="exit-notice-date"
                type="date"
                value={noticeDate}
                onChange={(event) => setNoticeDate(event.target.value)}
              />
            </Field>
          )}
          <Field>
            <FieldLabel htmlFor="exit-last-day">Last working day</FieldLabel>
            <Input
              id="exit-last-day"
              type="date"
              value={lastWorkingDay}
              onChange={(event) => setLastWorkingDay(event.target.value)}
            />
          </Field>
          {isHr && (
            <Field>
              <FieldLabel htmlFor="exit-notice-months">
                Notice period in months (optional)
              </FieldLabel>
              <Input
                id="exit-notice-months"
                inputMode="numeric"
                autoComplete="off"
                value={months}
                aria-describedby={
                  form.mode === 'record' ? 'exit-notice-hint' : undefined
                }
                onChange={(event) => setMonths(event.target.value.trim())}
              />
              {form.mode === 'record' && (
                <FieldDescription id="exit-notice-hint">
                  Leave this empty to use the months in their appointment
                  letter, if CampusHR has it.
                </FieldDescription>
              )}
            </Field>
          )}
          {form.mode !== 'edit' && (
            <Field>
              <FieldLabel htmlFor="exit-reason">Reason</FieldLabel>
              <Textarea
                id="exit-reason"
                maxLength={2000}
                value={reason}
                aria-describedby="exit-reason-hint"
                onChange={(event) => setReason(event.target.value)}
              />
              <FieldDescription id="exit-reason-hint">
                {form.mode === 'resign'
                  ? 'Seen by HR, the Principal, Super Admins and whoever approves it. It is not printed on your letters.'
                  : 'The person leaving can’t see this. It is not printed on their letters.'}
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
            <Button type="submit" disabled={save.isPending}>
              {save.isPending && <LoaderCircle className="animate-spin" />}
              {copy.submit}
            </Button>
          </DialogFooter>
        </form>
      </div>
    </WorkflowDialog>
  );
}
