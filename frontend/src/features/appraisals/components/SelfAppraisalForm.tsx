import { useEffect, useRef, useState } from 'react';
import { useFieldArray, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { LoaderCircle, Plus, Trash2 } from 'lucide-react';
import { useBlocker } from 'react-router-dom';
import { toast } from 'sonner';
import { z } from 'zod';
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
  FieldLegend,
  FieldSet,
} from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { ApiError } from '@/services/api';
import {
  deleteAppraisal,
  errorMessage,
  formatDate,
  saveAppraisal,
  submitAppraisal,
  TYPED_HEADINGS,
  type Appraisal,
  type SelfReport,
} from '../api/appraisals';

const MAX_COURSES = 30;
const classCount = z
  .string()
  .trim()
  .refine(
    (value) => value === '' || (/^\d+$/.test(value) && Number(value) <= 1000),
    'Enter a whole number up to 1000.',
  );
const activities = z.string().trim().max(5000, 'Use 5000 characters or fewer.');
// A draft may be unfinished. `findMissing` holds the rules for submitting.
const formSchema = z.object({
  courses: z.array(
    z.object({
      subject: z.string().trim().max(200, 'Use 200 characters or fewer.'),
      classesPlanned: classCount,
      classesHeld: classCount,
      feedback: z
        .string()
        .trim()
        .refine(
          (value) =>
            value === '' ||
            (/^\d(\.\d{1,2})?$/.test(value) && Number(value) <= 5),
          'Enter a number from 0 to 5.',
        ),
    }),
  ),
  department: activities,
  institute: activities,
  society: activities,
});
type FormValues = z.infer<typeof formSchema>;
type CourseField = keyof FormValues['courses'][number];

const BLANK = {
  subject: '',
  classesPlanned: '',
  classesHeld: '',
  feedback: '',
};
const HELP = {
  department: 'For example: timetable work, lab in-charge, student mentoring.',
  institute: 'For example: committees, admissions, college events.',
  society: 'For example: NSS, blood donation camps, village visits.',
} as const;

const text = (value: number | null) => (value === null ? '' : String(value));
const number = (value: string) => (value === '' ? null : Number(value));
const toForm = ({ courses, ...rest }: SelfReport): FormValues => ({
  ...rest,
  courses:
    courses.length === 0
      ? [BLANK]
      : courses.map((course) => ({
          subject: course.subject,
          classesPlanned: text(course.classesPlanned),
          classesHeld: text(course.classesHeld),
          feedback: text(course.feedback),
        })),
});
const isBlank = (course: FormValues['courses'][number]) =>
  Object.values(course).every((value) => value === '');
const toReport = ({ courses, ...rest }: FormValues): SelfReport => ({
  ...rest,
  courses: courses
    .filter((course) => !isBlank(course))
    .map((course) => ({
      subject: course.subject,
      classesPlanned: number(course.classesPlanned),
      classesHeld: number(course.classesHeld),
      feedback: number(course.feedback),
    })),
});

/** What is still needed before the report can be submitted. */
function findMissing({ courses }: FormValues) {
  const missing: [`courses.${number}.${CourseField}`, string][] = [];
  courses.forEach((course, index) => {
    if (isBlank(course) && courses.some((other) => !isBlank(other))) return;
    if (!course.subject)
      missing.push([`courses.${index}.subject`, 'Enter the subject name.']);
    if (!course.classesPlanned)
      missing.push([
        `courses.${index}.classesPlanned`,
        'Enter the classes planned.',
      ]);
    if (!course.classesHeld)
      missing.push([`courses.${index}.classesHeld`, 'Enter the classes held.']);
  });
  if (courses.every((course) => course.feedback === ''))
    missing.push([
      'courses.0.feedback',
      'Enter the feedback for at least one subject.',
    ]);
  return missing;
}

/** Today on campus as YYYY-MM-DD, whatever the device's time zone. */
const campusToday = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format();

export function SelfAppraisalForm({
  appraisal,
  onChanged,
  onDeleted,
  onReload,
}: {
  appraisal: Appraisal;
  onChanged: (appraisal: Appraisal) => void;
  onDeleted: () => void;
  onReload: () => Promise<Appraisal | undefined>;
}) {
  const {
    register,
    control,
    handleSubmit,
    setError,
    clearErrors,
    reset,
    getValues,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: toForm(appraisal.selfReport),
  });
  const courses = useFieldArray({ control, name: 'courses' });
  // The version these answers were loaded from; a background refresh of the
  // page must not hide that somebody changed it elsewhere.
  const [version, setVersion] = useState(appraisal.updatedAt);
  const leaving = useRef(false);
  const [dialog, setDialog] = useState<'submit' | 'delete' | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<{
    message: string;
    stale: boolean;
  } | null>(null);
  const working = busy || isSubmitting;

  const blocker = useBlocker(() => isDirty && !leaving.current);
  useEffect(() => {
    if (!isDirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [isDirty]);

  /** Runs one change; false when the server refused it. */
  async function attempt(run: () => Promise<void>) {
    setBusy(true);
    setFailure(null);
    try {
      await run();
      return true;
    } catch (error) {
      setFailure({
        message: errorMessage(error),
        stale: error instanceof ApiError && error.status === 409,
      });
      return false;
    } finally {
      setBusy(false);
      setDialog(null);
    }
  }
  async function saveNow(values: FormValues) {
    const saved = await saveAppraisal(appraisal.id, {
      updatedAt: version,
      selfReport: toReport(values),
    });
    setVersion(saved.updatedAt);
    reset(values);
    onChanged(saved);
    return saved.updatedAt;
  }

  const save = handleSubmit(async (values) => {
    const saved = await attempt(async () => void (await saveNow(values)));
    if (saved) toast.success('Draft saved.');
  });
  const askToSubmit = handleSubmit((values) => {
    setFailure(null);
    const missing = findMissing(values);
    missing.forEach(([name, message], index) =>
      setError(name, { message }, { shouldFocus: index === 0 }),
    );
    if (missing.length === 0) setDialog('submit');
  });
  const submit = () =>
    attempt(async () => {
      const latest = isDirty
        ? await saveNow(formSchema.parse(getValues()))
        : version;
      const sent = await submitAppraisal(appraisal.id, latest);
      toast.success('Appraisal submitted.');
      onChanged(sent);
    });
  const remove = () =>
    attempt(async () => {
      await deleteAppraisal(appraisal.id);
      leaving.current = true;
      toast.success('Draft deleted.');
      onDeleted();
    });
  const loadLatest = () =>
    attempt(async () => {
      const latest = await onReload();
      if (!latest) throw new Error('No answer');
      setVersion(latest.updatedAt);
      reset(toForm(latest.selfReport));
    });

  const courseField = (
    index: number,
    name: CourseField,
    label: string,
    inputMode?: 'numeric' | 'decimal',
  ) => {
    const id = `course-${index}-${name}`;
    const error = errors.courses?.[index]?.[name];
    return (
      <Field data-invalid={Boolean(error)}>
        <FieldLabel htmlFor={id}>{label}</FieldLabel>
        <Input
          id={id}
          inputMode={inputMode}
          autoComplete="off"
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
          {...register(`courses.${index}.${name}`)}
        />
        {error && <FieldError id={`${id}-error`}>{error.message}</FieldError>}
      </Field>
    );
  };

  return (
    <form noValidate aria-busy={working} className="flex flex-col gap-6">
      {appraisal.returnNote && (
        <div className="rounded-lg border border-warning-ink/25 bg-warning-surface px-4 py-3 wrap-break-word text-warning-ink">
          <p className="font-medium">Sent back with this note</p>
          <p className="whitespace-pre-line">{appraisal.returnNote}</p>
        </div>
      )}

      <FieldSet>
        <FieldLegend>Teaching ({appraisal.scoring.teaching} marks)</FieldLegend>
        <FieldDescription>
          Add each subject you taught this year. Enter the average student
          feedback out of 5. It gives up to {appraisal.scoring.feedback} marks.
        </FieldDescription>
        {courses.fields.map((field, index) => (
          <div
            key={field.id}
            role="group"
            aria-label={`Subject ${index + 1} details`}
            className="flex flex-col gap-4 border-b pb-5"
          >
            <div className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                {courseField(index, 'subject', `Subject ${index + 1}`)}
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="mt-7"
                aria-label={`Remove subject ${index + 1}`}
                disabled={courses.fields.length === 1}
                onClick={() => {
                  clearErrors('courses');
                  courses.remove(index);
                }}
              >
                <Trash2 />
              </Button>
            </div>
            <div className="grid grid-cols-2 items-start gap-4 sm:grid-cols-3">
              {courseField(
                index,
                'classesPlanned',
                'Classes planned',
                'numeric',
              )}
              {courseField(index, 'classesHeld', 'Classes held', 'numeric')}
              {courseField(index, 'feedback', 'Feedback out of 5', 'decimal')}
            </div>
          </div>
        ))}
        <Button
          type="button"
          variant="outline"
          className="self-start"
          disabled={courses.fields.length >= MAX_COURSES}
          onClick={() => courses.append(BLANK)}
        >
          <Plus />
          Add a subject
        </Button>
      </FieldSet>

      {(['department', 'institute', 'society'] as const).map((heading) => {
        const id = `appraisal-${heading}`;
        const error = errors[heading];
        return (
          <Field key={heading} data-invalid={Boolean(error)}>
            <FieldLabel htmlFor={id}>
              {TYPED_HEADINGS[heading]} ({appraisal.scoring[heading]} marks)
            </FieldLabel>
            <FieldDescription id={`${id}-help`}>
              {HELP[heading]}
            </FieldDescription>
            <Textarea
              id={id}
              className="min-h-28"
              aria-invalid={Boolean(error)}
              aria-describedby={`${id}-help${error ? ` ${id}-error` : ''}`}
              {...register(heading)}
            />
            {error && (
              <FieldError id={`${id}-error`}>{error.message}</FieldError>
            )}
          </Field>
        );
      })}

      {failure && (
        <div className="flex flex-wrap items-center gap-3">
          <FieldError>{failure.message}</FieldError>
          {failure.stale && (
            <Button
              type="button"
              variant="outline"
              disabled={working}
              onClick={() => void loadLatest()}
            >
              Load latest and replace what I typed
            </Button>
          )}
        </div>
      )}
      <div className="flex flex-wrap gap-3">
        <Button type="button" disabled={working} onClick={askToSubmit}>
          Submit for review
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={working}
          onClick={save}
        >
          {working && <LoaderCircle className="animate-spin" />}
          Save draft
        </Button>
        {!appraisal.submittedAt && (
          <Button
            type="button"
            variant="ghost"
            disabled={working}
            onClick={() => setDialog('delete')}
          >
            Delete draft
          </Button>
        )}
      </div>

      {dialog === 'submit' && (
        <ConfirmDialog
          title="Submit your appraisal?"
          busy={working}
          confirmLabel="Submit"
          onConfirm={() => void submit()}
          onClose={() => setDialog(null)}
        >
          {appraisal.year.endDate > campusToday() &&
            `This academic year ends on ${formatDate(appraisal.year.endDate)}; records after today will not be included. `}
          You cannot change it after this unless it is sent back to you.
        </ConfirmDialog>
      )}
      {dialog === 'delete' && (
        <ConfirmDialog
          title="Delete this draft?"
          busy={working}
          confirmLabel="Delete draft"
          destructive
          onConfirm={() => void remove()}
          onClose={() => setDialog(null)}
        >
          Everything typed for {appraisal.year.name} will be lost. You can start
          again later.
        </ConfirmDialog>
      )}
      {blocker.state === 'blocked' && (
        <ConfirmDialog
          title="Leave without saving?"
          confirmLabel="Leave without saving"
          cancelLabel="Keep editing"
          destructive
          onConfirm={() => blocker.proceed()}
          onClose={() => blocker.reset()}
        >
          Your latest changes are not saved.
        </ConfirmDialog>
      )}
    </form>
  );
}

function ConfirmDialog({
  title,
  children,
  confirmLabel,
  cancelLabel = 'Cancel',
  destructive = false,
  busy = false,
  onConfirm,
  onClose,
}: {
  title: string;
  children: React.ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  destructive?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <WorkflowDialog busy={busy} onDismiss={onClose} className="sm:max-w-md">
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{children}</DialogDescription>
      </DialogHeader>
      <DialogFooter className="mt-5">
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={onClose}
        >
          {cancelLabel}
        </Button>
        <Button
          type="button"
          variant={destructive ? 'destructive' : 'default'}
          disabled={busy}
          onClick={onConfirm}
        >
          {busy && <LoaderCircle className="animate-spin" />}
          {confirmLabel}
        </Button>
      </DialogFooter>
    </WorkflowDialog>
  );
}
