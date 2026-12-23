import { useRef } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { LoaderCircle } from 'lucide-react';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { ApiError } from '@/services/api';
import type { Employee } from '../api/employees';
import {
  getPersonalDetails,
  PERSONAL_GROUPS,
  updatePersonalDetails,
  type PersonalDetails,
  type PersonalField,
  type PersonalFieldName,
  type PersonalInput,
} from '../api/personal-details';

const text = (max: number) =>
  z.string().trim().max(max, `Use ${max} characters or fewer.`);
const PAIR = 'Enter both a name and a phone number.';

// The server checks these again, and the dates against each other.
const formSchema = z
  .object({
    address: text(500),
    emergencyContactName: text(120),
    emergencyContactRelation: text(60),
    emergencyContactPhone: z
      .string()
      .trim()
      .regex(/^(\+?[0-9 ()-]{7,20})?$/, 'Enter a valid phone number.'),
    bloodGroup: z.string(),
    dateOfBirth: z.string(),
    gender: z.string(),
    socialCategory: z.string(),
    religiousCommunity: z.string(),
    hasDisability: z.string(),
    teachingSince: z.string(),
    nonTeachingYears: z
      .string()
      .trim()
      .regex(/^([0-9]|[1-5][0-9]|60)?$/, 'Enter whole years, 0–60.'),
    highestQualificationLevel: z.string(),
    teachingEligibility: z.string(),
    disciplineCategory: text(120),
    disciplineGroup: text(120),
    orcidId: z
      .string()
      .trim()
      .toUpperCase()
      .regex(
        /^((\d{4}-){3}\d{3}[\dX])?$/,
        'Enter the ORCID iD as 0000-0000-0000-0000.',
      ),
    scopusId: text(30),
    aicteId: text(50),
    vtuId: text(50),
  } satisfies Record<PersonalFieldName, z.ZodType<string, string>>)
  .superRefine((values, context) => {
    const { emergencyContactName: name, emergencyContactPhone: phone } = values;
    if (!name && (phone || values.emergencyContactRelation)) {
      context.addIssue({
        code: 'custom',
        path: ['emergencyContactName'],
        message: PAIR,
      });
    } else if (name && !phone) {
      context.addIssue({
        code: 'custom',
        path: ['emergencyContactPhone'],
        message: PAIR,
      });
    }
  });
type FormValues = z.infer<typeof formSchema>;

const FIELD_NAMES = Object.keys(formSchema.shape) as PersonalFieldName[];

const toValues = (details: PersonalDetails) =>
  Object.fromEntries(
    FIELD_NAMES.map((name) => [name, String(details[name] ?? '')]),
  ) as FormValues;

function toInput(values: FormValues, names: PersonalFieldName[]) {
  return Object.fromEntries(
    names.map((name) => {
      const value = values[name];
      if (value === '') return [name, null];
      if (name === 'hasDisability') return [name, value === 'true'];
      if (name === 'nonTeachingYears') return [name, Number(value)];
      return [name, value];
    }),
  ) as PersonalInput;
}

// A Select option can't have an empty value.
const NOT_RECORDED = 'NOT_RECORDED';

export function PersonalDetailsForm({
  employee,
  isSelf,
  edit,
  details,
  onClose,
}: {
  employee: Employee;
  isSelf: boolean;
  edit: 'all' | 'own';
  details: PersonalDetails;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const opener = useRef(document.activeElement);
  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    setFocus,
    formState: { errors, isSubmitting, dirtyFields },
  } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: toValues(details),
  });
  const keep = (latest: PersonalDetails) =>
    queryClient.setQueryData(['personal-details', employee.id], latest);

  const loadLatest = useMutation({
    mutationFn: () => getPersonalDetails(employee.id),
    gcTime: 0,
    onSuccess: (latest) => {
      keep(latest);
      reset(toValues(latest));
      // reset() forgets the fields until they render again.
      requestAnimationFrame(() => setFocus('address'));
      toast.success('Latest details loaded. Make your changes again.');
    },
    onError: (error) =>
      toast.error(
        error instanceof ApiError
          ? error.message
          : 'Could not load. Try again.',
      ),
  });

  const submit = handleSubmit(async (values) => {
    const changed = FIELD_NAMES.filter((name) => dirtyFields[name]);
    if (changed.length === 0) return onClose();
    const input = toInput(values, changed);
    try {
      const updatedAt = await updatePersonalDetails(employee.id, {
        ...input,
        updatedAt: details.updatedAt,
      });
      // Loading them again would be recorded as another viewing.
      keep({ ...details, ...input, updatedAt });
      toast.success('Personal details saved.');
      onClose();
    } catch (error) {
      setError('root', {
        type: error instanceof ApiError ? error.code : undefined,
        message:
          error instanceof ApiError
            ? error.message
            : 'Something went wrong. Try again.',
      });
    }
  });

  function fieldControl({ name, type, options, hint }: PersonalField) {
    const shared = {
      id: `personal-${name}`,
      'aria-invalid': Boolean(errors[name]),
      'aria-describedby':
        [
          hint && `personal-${name}-hint`,
          errors[name] && `personal-${name}-error`,
        ]
          .filter(Boolean)
          .join(' ') || undefined,
    };
    if (options) {
      return (
        <Controller
          control={control}
          name={name}
          render={({ field }) => (
            <Select
              value={field.value || NOT_RECORDED}
              onValueChange={(value) =>
                field.onChange(value === NOT_RECORDED ? '' : value)
              }
            >
              <SelectTrigger {...shared} ref={field.ref}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NOT_RECORDED}>Not recorded</SelectItem>
                {Object.entries(options).map(([value, label]) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        />
      );
    }
    // Off, so a browser never fills HR's own details into someone's record.
    if (type === 'address') {
      return <Textarea {...shared} autoComplete="off" {...register(name)} />;
    }
    return (
      <Input
        {...shared}
        type={type ?? 'text'}
        inputMode={name === 'nonTeachingYears' ? 'numeric' : undefined}
        autoComplete="off"
        {...register(name)}
      />
    );
  }

  const groups = PERSONAL_GROUPS.map((group) => ({
    ...group,
    fields: group.fields.filter((field) => edit === 'all' || field.own),
  })).filter((group) => group.fields.length > 0);

  return (
    <Dialog open onOpenChange={(open) => !open && !isSubmitting && onClose()}>
      <DialogContent
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-2xl"
        // A stray click must not throw away a long form.
        onInteractOutside={(event) => event.preventDefault()}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          (opener.current as HTMLElement | null)?.focus();
        }}
      >
        <DialogHeader>
          <DialogTitle>
            {isSelf
              ? 'Your personal details'
              : `Personal details of ${employee.firstName} ${employee.lastName}`}
          </DialogTitle>
          <DialogDescription>
            {edit === 'own'
              ? 'All fields are optional. To correct your date of birth or other details, ask HR.'
              : 'All fields are optional. The audit log records which fields changed, not what they say.'}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="flex flex-col gap-6">
          {groups.map(({ title, fields }) => (
            <FieldSet key={title}>
              <FieldLegend>{title}</FieldLegend>
              <div className="grid gap-4 sm:grid-cols-2">
                {fields.map((field) => (
                  <Field
                    key={field.name}
                    className={
                      field.type === 'address' ? 'sm:col-span-2' : undefined
                    }
                    data-invalid={Boolean(errors[field.name])}
                  >
                    <FieldLabel htmlFor={`personal-${field.name}`}>
                      {field.label}
                    </FieldLabel>
                    {fieldControl(field)}
                    {field.hint && (
                      <FieldDescription id={`personal-${field.name}-hint`}>
                        {field.hint}
                      </FieldDescription>
                    )}
                    {errors[field.name] && (
                      <FieldError id={`personal-${field.name}-error`}>
                        {errors[field.name]?.message}
                      </FieldError>
                    )}
                  </Field>
                ))}
              </div>
            </FieldSet>
          ))}
          {errors.root && errors.root.type !== 'RECORD_CHANGED' && (
            <FieldError>{errors.root.message}</FieldError>
          )}
          {errors.root?.type === 'RECORD_CHANGED' && (
            <div className="flex flex-col items-start gap-3 rounded-lg border border-destructive/30 p-4">
              <FieldError>
                Someone changed these details after you opened them, so nothing
                was saved. Loading the latest details replaces what you typed
                here.
                {!isSelf && ' It is recorded as another opening.'}
              </FieldError>
              <Button
                type="button"
                variant="outline"
                disabled={loadLatest.isPending}
                onClick={() => loadLatest.mutate()}
              >
                {loadLatest.isPending && (
                  <LoaderCircle className="animate-spin" />
                )}
                Load latest
              </Button>
            </div>
          )}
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
              Save details
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
