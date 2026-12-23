import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { LoaderCircle } from 'lucide-react';
import { toast } from 'sonner';
import { z } from 'zod';
import { EmptyState } from '@/components/shared/EmptyState';
import { WorkflowDialog } from '@/components/shared/WorkflowDialog';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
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
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import {
  errorMessage,
  getReview,
  sendReview,
  TYPED_HEADINGS,
  type AppraisalReview,
  type AppraisalRow,
  type ConfidentialResult,
  type Scoring,
  type TypedHeading,
} from '../api/appraisals';
import {
  AppraisalFacts,
  MarkRow,
  MarksList,
  SelfReportView,
} from './AppraisalReport';

const HEADINGS = Object.keys(TYPED_HEADINGS) as TypedHeading[];
const NOTE_MAX = 2000;

const mark = (max: number) =>
  z
    .string()
    .trim()
    .min(1, 'Enter a mark.')
    .refine(
      (value) => /^\d+(\.[05])?$/.test(value) && Number(value) <= max,
      `Enter 0 to ${max}, in halves.`,
    );
const longText = z
  .string()
  .trim()
  .max(NOTE_MAX, `Use ${NOTE_MAX} characters or fewer.`);
const formSchema = (scoring: Scoring) =>
  z.object({
    teaching: mark(scoring.teaching),
    department: mark(scoring.department),
    institute: mark(scoring.institute),
    society: mark(scoring.society),
    confidentialScore: mark(scoring.confidential),
    note: longText,
    confidentialNote: longText,
  });
type FormValues = z.infer<ReturnType<typeof formSchema>>;

/** The confidential review: marks to enter when it is waiting, else read-only. */
export function ReviewDialog({
  row,
  isPrincipal,
  onDone,
  onClose,
}: {
  row: AppraisalRow;
  isPrincipal: boolean;
  onDone: () => void;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  // Fetched afresh each time and not kept: it is confidential, and what is on
  // screen must stay the version the marks are for.
  const review = useQuery({
    queryKey: ['appraisal-review', row.id],
    queryFn: () => getReview(row.id),
    gcTime: 0,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });
  const close = () => (dirty ? setConfirmClose(true) : onClose());
  const waiting =
    review.data?.status === 'PENDING_HOD' ||
    (isPrincipal && review.data?.status === 'PENDING_PRINCIPAL');

  return (
    <WorkflowDialog busy={busy} onDismiss={close} className="sm:max-w-3xl">
      <DialogHeader>
        <DialogTitle>{row.employee.name}</DialogTitle>
        <DialogDescription>
          {row.employee.designation}, {row.employee.department.name} · Appraisal
          for {row.year.name}
        </DialogDescription>
      </DialogHeader>
      <div className="mt-5 flex flex-col gap-6">
        {review.isPending ? (
          <div role="status">
            <span className="sr-only">Loading the appraisal…</span>
            <Skeleton className="h-64 w-full" />
          </div>
        ) : review.isError ? (
          <div role="alert">
            <EmptyState
              title="The appraisal could not be loaded"
              description={errorMessage(review.error)}
              actionLabel="Try again"
              onAction={() => void review.refetch()}
            />
          </div>
        ) : (
          <>
            <div className="grid gap-6 md:grid-cols-2">
              <SelfReportView report={review.data.selfReport} />
              <AppraisalFacts facts={review.data.facts} />
            </div>
            {review.data.hodReview && (
              <ConfidentialMarks
                title="HOD’s marks"
                result={review.data.hodReview}
                scoring={review.data.scoring}
              />
            )}
            {review.data.finalReview && (
              <ConfidentialMarks
                title="Principal’s marks"
                result={review.data.finalReview}
                scoring={review.data.scoring}
              />
            )}
            {waiting && (
              <ReviewForm
                review={review.data}
                isPrincipal={isPrincipal}
                onBusy={setBusy}
                onDirty={() => setDirty(true)}
                onCancel={close}
                onDone={onDone}
              />
            )}
          </>
        )}
        {!waiting && (
          <DialogFooter>
            <Button variant="outline" onClick={onClose}>
              Close
            </Button>
          </DialogFooter>
        )}
      </div>
      {confirmClose && (
        <WorkflowDialog
          onDismiss={() => setConfirmClose(false)}
          className="sm:max-w-md"
        >
          <DialogHeader>
            <DialogTitle>Close without sending?</DialogTitle>
            <DialogDescription>
              The marks and comments you typed will be lost.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="mt-5">
            <Button variant="outline" onClick={() => setConfirmClose(false)}>
              Keep editing
            </Button>
            <Button variant="destructive" onClick={onClose}>
              Close without sending
            </Button>
          </DialogFooter>
        </WorkflowDialog>
      )}
    </WorkflowDialog>
  );
}

const ConfidentialMarks = ({
  title,
  result,
  scoring,
}: {
  title: string;
  result: ConfidentialResult;
  scoring: Scoring;
}) => (
  <div className="flex flex-col gap-3">
    <MarksList
      title={title}
      result={result}
      scoring={scoring}
      extra={
        <>
          <MarkRow
            label="Confidential report"
            value={result.confidentialScore}
            max={scoring.confidential}
          />
          <MarkRow
            label="Total with confidential report"
            value={result.totalOutOf100}
            max={result.outOf + scoring.confidential}
            strong
          />
        </>
      }
    />
    {result.confidentialNote && (
      <p className="wrap-break-word whitespace-pre-line">
        <span className="text-muted-foreground">Confidential note: </span>
        {result.confidentialNote}
      </p>
    )}
  </div>
);

function ReviewForm({
  review,
  isPrincipal,
  onBusy,
  onDirty,
  onCancel,
  onDone,
}: {
  review: AppraisalReview;
  isPrincipal: boolean;
  onBusy: (busy: boolean) => void;
  onDirty: () => void;
  onCancel: () => void;
  onDone: () => void;
}) {
  const { scoring, hodReview } = review;
  const skipsHod = isPrincipal && review.status === 'PENDING_HOD';
  const [returning, setReturning] = useState(false);
  const [returnNote, setReturnNote] = useState('');
  const [withoutHod, setWithoutHod] = useState(false);
  const [problem, setProblem] = useState<{
    field: 'note' | 'withoutHod' | 'server';
    message: string;
  } | null>(null);
  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(formSchema(scoring)),
    defaultValues: {
      teaching: '',
      department: '',
      institute: '',
      society: '',
      confidentialScore: '',
      note: '',
      confidentialNote: '',
    },
  });
  const [sending, setSending] = useState(false);
  const busy = isSubmitting || sending;

  async function send(body: Parameters<typeof sendReview>[1], done: string) {
    if (skipsHod && !withoutHod)
      return setProblem({
        field: 'withoutHod',
        message: 'Confirm this to go ahead without the HOD.',
      });
    setProblem(null);
    setSending(true);
    onBusy(true);
    try {
      await sendReview(review.id, body);
    } catch (error) {
      setProblem({ field: 'server', message: errorMessage(error) });
      return;
    } finally {
      setSending(false);
      onBusy(false);
    }
    toast.success(done);
    onDone();
  }
  const base = { updatedAt: review.updatedAt, withoutHod };
  const complete = handleSubmit((values) =>
    send(
      {
        ...base,
        action: 'COMPLETE',
        marks: {
          teaching: Number(values.teaching),
          department: Number(values.department),
          institute: Number(values.institute),
          society: Number(values.society),
        },
        note: values.note,
        confidentialScore: Number(values.confidentialScore),
        confidentialNote: values.confidentialNote,
      },
      isPrincipal ? 'Appraisal completed.' : 'Review sent to the Principal.',
    ),
  );
  const sendBack = () => {
    const note = returnNote.trim();
    if (note.length < 3)
      return setProblem({
        field: 'note',
        message: 'Say what needs to change.',
      });
    return send({ ...base, action: 'RETURN', note }, 'Appraisal sent back.');
  };
  const copyHodMarks = () => {
    if (!hodReview) return;
    onDirty();
    const options = { shouldValidate: true, shouldDirty: true };
    for (const heading of HEADINGS)
      setValue(heading, String(hodReview.marks[heading]), options);
    setValue('confidentialScore', String(hodReview.confidentialScore), options);
  };

  const markField = (
    name: TypedHeading | 'confidentialScore',
    label: string,
    max: number,
  ) => {
    const id = `review-${name}`;
    const error = errors[name];
    return (
      <Field key={name} data-invalid={Boolean(error)}>
        <FieldLabel htmlFor={id}>
          {label} (out of {max})
        </FieldLabel>
        <Input
          id={id}
          inputMode="decimal"
          autoComplete="off"
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
          {...register(name)}
        />
        {error && <FieldError id={`${id}-error`}>{error.message}</FieldError>}
      </Field>
    );
  };
  const noteField = (
    name: 'note' | 'confidentialNote',
    label: string,
    help: string,
  ) => {
    const id = `review-${name}`;
    const error = errors[name];
    return (
      <Field data-invalid={Boolean(error)}>
        <FieldLabel htmlFor={id}>{label}</FieldLabel>
        <FieldDescription id={`${id}-help`}>{help}</FieldDescription>
        <Textarea
          id={id}
          aria-invalid={Boolean(error)}
          aria-describedby={`${id}-help${error ? ` ${id}-error` : ''}`}
          {...register(name)}
        />
        {error && <FieldError id={`${id}-error`}>{error.message}</FieldError>}
      </Field>
    );
  };

  return (
    <form
      noValidate
      aria-busy={busy}
      onChange={onDirty}
      onSubmit={(event) => {
        event.preventDefault();
        void (returning ? sendBack() : complete());
      }}
      className="flex flex-col gap-5 border-t pt-5"
    >
      {returning ? (
        <Field data-invalid={problem?.field === 'note'}>
          <FieldLabel htmlFor="review-return">What needs to change?</FieldLabel>
          <FieldDescription id="review-return-help">
            The teacher reads this. Any marks given so far are removed.
          </FieldDescription>
          <Textarea
            id="review-return"
            autoFocus
            maxLength={NOTE_MAX}
            value={returnNote}
            onChange={(event) => setReturnNote(event.target.value)}
            aria-invalid={problem?.field === 'note'}
            aria-describedby={`review-return-help${problem?.field === 'note' ? ' review-return-error' : ''}`}
          />
          {problem?.field === 'note' && (
            <FieldError id="review-return-error">{problem.message}</FieldError>
          )}
        </Field>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-base font-medium">Your marks</h3>
            {hodReview && (
              <Button type="button" variant="outline" onClick={copyHodMarks}>
                Start from the HOD’s marks
              </Button>
            )}
          </div>
          <p className="text-muted-foreground tabular-nums">
            Student feedback gives {review.feedbackMark} out of{' '}
            {scoring.feedback}. It is calculated from the averages the teacher
            entered.
          </p>
          <div className="grid items-start gap-4 sm:grid-cols-2">
            {HEADINGS.map((heading) =>
              markField(heading, TYPED_HEADINGS[heading], scoring[heading]),
            )}
          </div>
          {noteField(
            'note',
            'Comments (optional)',
            isPrincipal
              ? 'The teacher and HR can read this.'
              : 'The Principal reads this. The teacher does not.',
          )}
          <div className="flex flex-col gap-4 rounded-lg border p-4">
            <div>
              <h4 className="font-medium">Confidential report</h4>
              <p className="text-sm text-muted-foreground">
                Only the HOD who reviews this and the Principal can read it.
              </p>
            </div>
            {markField(
              'confidentialScore',
              'Confidential mark',
              scoring.confidential,
            )}
            {noteField(
              'confidentialNote',
              'Confidential note (optional)',
              'Never shown to the teacher or HR.',
            )}
          </div>
        </>
      )}

      {skipsHod && (
        <Field data-invalid={problem?.field === 'withoutHod'}>
          <div className="flex min-h-11 items-center gap-3">
            <Checkbox
              id="review-without-hod"
              checked={withoutHod}
              onCheckedChange={(value) => setWithoutHod(value === true)}
              aria-invalid={problem?.field === 'withoutHod'}
              aria-describedby={
                problem?.field === 'withoutHod'
                  ? 'review-without-hod-error'
                  : undefined
              }
            />
            <FieldLabel
              htmlFor="review-without-hod"
              className="min-h-11 items-center"
            >
              The HOD has not reviewed this yet. Go ahead without the HOD.
            </FieldLabel>
          </div>
          {problem?.field === 'withoutHod' && (
            <FieldError id="review-without-hod-error">
              {problem.message}
            </FieldError>
          )}
        </Field>
      )}
      {problem?.field === 'server' && (
        <FieldError>{problem.message}</FieldError>
      )}
      {isPrincipal && !returning && (
        <p className="text-muted-foreground">
          Completing locks this appraisal. It cannot be changed or sent back
          afterwards.
        </p>
      )}
      <DialogFooter>
        <Button
          type="button"
          variant="ghost"
          disabled={busy}
          onClick={() => {
            setProblem(null);
            setReturning(!returning);
          }}
        >
          {returning ? 'Back to marks' : 'Send back instead'}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={onCancel}
        >
          Cancel
        </Button>
        <Button type="submit" disabled={busy}>
          {busy && <LoaderCircle className="animate-spin" />}
          {returning
            ? 'Send back'
            : isPrincipal
              ? 'Complete appraisal'
              : 'Send to Principal'}
        </Button>
      </DialogFooter>
    </form>
  );
}
