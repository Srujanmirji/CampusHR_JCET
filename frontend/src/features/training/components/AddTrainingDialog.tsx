import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { LoaderCircle } from 'lucide-react';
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
  FieldError,
  FieldGroup,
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
import { ApiError } from '@/services/api';
import { addTraining, TRAINING_MODES } from '../api/training';

const DAY_MS = 86_400_000;
const HOURS_PER_DAY = 24;
const UNITS = { DAYS: 'Days', HOURS: 'Hours' } as const;

/** Today on campus as YYYY-MM-DD, whatever the device's time zone. */
const campusToday = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format();

const trainingDate = (missing: string) =>
  z.iso
    .date(missing)
    .refine((value) => value >= '1950-01-01', 'Enter a year from 1950 on.');

// The server checks the same rules; these messages sit beside each field.
const formSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(3, 'Enter the course or workshop name.')
      .max(300, 'Use 300 characters or fewer.'),
    organiser: z
      .string()
      .trim()
      .min(2, 'Enter who ran it.')
      .max(200, 'Use 200 characters or fewer.'),
    mode: z.enum(['ONLINE', 'OFFLINE', 'HYBRID'], {
      error: 'Choose how it was held.',
    }),
    startDate: trainingDate('Enter the start date.'),
    endDate: trainingDate('Enter the end date.'),
    duration: z
      .string()
      .trim()
      .refine((value) => Number(value) > 0, 'Enter a number above 0.'),
    durationUnit: z.enum(['HOURS', 'DAYS']),
    certificateNumber: z
      .string()
      .trim()
      .max(100, 'Use 100 characters or fewer.'),
  })
  .superRefine((value, ctx) => {
    const fail = (path: string, message: string) =>
      ctx.addIssue({ code: 'custom', path: [path], message });
    if (value.endDate < value.startDate)
      return fail('endDate', 'The end date must be on or after the start.');
    if (value.endDate > campusToday())
      return fail('endDate', 'Add training only after it has finished.');
    const days =
      (Date.parse(value.endDate) - Date.parse(value.startDate)) / DAY_MS + 1;
    const longest = value.durationUnit === 'DAYS' ? days : days * HOURS_PER_DAY;
    if (Number(value.duration) > longest)
      fail(
        'duration',
        `These dates cover ${days} ${days === 1 ? 'day' : 'days'}. Enter ${longest} or less.`,
      );
  });
type FormValues = z.infer<typeof formSchema>;

export function AddTrainingDialog({
  employeeId,
  onSaved,
  onClose,
}: {
  employeeId: string;
  onSaved: () => Promise<unknown>;
  onClose: () => void;
}) {
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      title: '',
      organiser: '',
      mode: '' as 'ONLINE',
      startDate: '',
      endDate: '',
      duration: '',
      durationUnit: 'DAYS',
      certificateNumber: '',
    },
  });

  const submit = handleSubmit(async (values) => {
    try {
      await addTraining(employeeId, {
        ...values,
        duration: Number(values.duration),
        certificateNumber: values.certificateNumber || null,
      });
    } catch (error) {
      setError('root', {
        message:
          error instanceof ApiError
            ? error.message
            : 'Something went wrong. Try again.',
      });
      return;
    }
    await onSaved();
    toast.success('Training added.');
    onClose();
  });

  const id = (name: keyof FormValues) => `training-${name}`;
  const fieldError = (name: keyof FormValues) =>
    errors[name] && (
      <FieldError id={`${id(name)}-error`}>{errors[name].message}</FieldError>
    );
  const described = (name: keyof FormValues) => ({
    id: id(name),
    'aria-invalid': Boolean(errors[name]),
    'aria-describedby': errors[name] ? `${id(name)}-error` : undefined,
  });
  const invalid = (name: keyof FormValues) => ({
    'data-invalid': Boolean(errors[name]),
  });
  const today = campusToday();

  return (
    <WorkflowDialog
      busy={isSubmitting}
      onDismiss={onClose}
      className="sm:max-w-lg"
    >
      <DialogHeader>
        <DialogTitle>Add training</DialogTitle>
        <DialogDescription>
          Record a course or workshop that has finished.
        </DialogDescription>
      </DialogHeader>
      <form
        onSubmit={submit}
        noValidate
        aria-busy={isSubmitting}
        className="mt-5 flex flex-col gap-5"
      >
        <FieldGroup>
          <Field {...invalid('title')}>
            <FieldLabel htmlFor={id('title')}>
              Course or workshop name
            </FieldLabel>
            <Input {...described('title')} {...register('title')} />
            {fieldError('title')}
          </Field>
          <Field {...invalid('organiser')}>
            <FieldLabel htmlFor={id('organiser')}>Organised by</FieldLabel>
            <Input {...described('organiser')} {...register('organiser')} />
            {fieldError('organiser')}
          </Field>
          <Field {...invalid('mode')}>
            <FieldLabel htmlFor={id('mode')}>How it was held</FieldLabel>
            <Controller
              control={control}
              name="mode"
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger ref={field.ref} {...described('mode')}>
                    <SelectValue placeholder="Choose" />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(TRAINING_MODES).map(([value, label]) => (
                      <SelectItem key={value} value={value}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
            {fieldError('mode')}
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field {...invalid('startDate')}>
              <FieldLabel htmlFor={id('startDate')}>Start date</FieldLabel>
              <Input
                type="date"
                max={today}
                {...described('startDate')}
                {...register('startDate', {
                  deps: ['endDate', 'duration'],
                })}
              />
              {fieldError('startDate')}
            </Field>
            <Field {...invalid('endDate')}>
              <FieldLabel htmlFor={id('endDate')}>End date</FieldLabel>
              <Input
                type="date"
                max={today}
                {...described('endDate')}
                {...register('endDate', { deps: ['duration'] })}
              />
              {fieldError('endDate')}
            </Field>
          </div>
          <div className="grid grid-cols-2 items-start gap-4">
            <Field {...invalid('duration')}>
              <FieldLabel htmlFor={id('duration')}>Length</FieldLabel>
              <Input
                inputMode="decimal"
                autoComplete="off"
                {...described('duration')}
                {...register('duration')}
              />
              {fieldError('duration')}
            </Field>
            <Field>
              <FieldLabel htmlFor={id('durationUnit')}>
                Days or hours
              </FieldLabel>
              <Controller
                control={control}
                name="durationUnit"
                rules={{ deps: ['duration'] }}
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger {...described('durationUnit')}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(UNITS).map(([value, label]) => (
                        <SelectItem key={value} value={value}>
                          {label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
          </div>
          <Field {...invalid('certificateNumber')}>
            <FieldLabel htmlFor={id('certificateNumber')}>
              Certificate number (optional)
            </FieldLabel>
            <Input
              autoComplete="off"
              {...described('certificateNumber')}
              {...register('certificateNumber')}
            />
            {fieldError('certificateNumber')}
          </Field>
        </FieldGroup>
        {errors.root && <FieldError>{errors.root.message}</FieldError>}
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            disabled={isSubmitting}
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting && <LoaderCircle className="animate-spin" />}
            Save training
          </Button>
        </DialogFooter>
      </form>
    </WorkflowDialog>
  );
}
