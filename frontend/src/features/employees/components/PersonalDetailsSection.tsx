import { useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Eye, Pencil } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiError } from '@/services/api';
import type { Employee } from '../api/employees';
import {
  getPersonalDetails,
  PERSONAL_GROUPS,
  type PersonalDetails,
  type PersonalField,
} from '../api/personal-details';
import { showDate } from '../utils/dates';
import { Detail } from './Detail';
import { PersonalDetailsForm } from './PersonalDetailsForm';

function show(
  { name, type, options }: PersonalField,
  details: PersonalDetails,
) {
  const value = details[name];
  if (value === null) return null;
  if (type === 'date') return showDate(String(value));
  return options?.[String(value)] ?? String(value);
}

/**
 * Private details. The server records each time someone else's are opened, so
 * they load once per click and are forgotten when the profile closes.
 */
export function PersonalDetailsSection({
  employee,
  isSelf,
  edit,
}: {
  employee: Employee;
  isSelf: boolean;
  /** Which fields the viewer may change; undefined for none. */
  edit?: 'all' | 'own';
}) {
  const [opened, setOpened] = useState(isSelf);
  const heading = useRef<HTMLHeadingElement>(null);
  const [editing, setEditing] = useState(false);
  const personal = useQuery({
    // Not under 'employees': refreshing those would open this again.
    queryKey: ['personal-details', employee.id],
    queryFn: () => getPersonalDetails(employee.id),
    enabled: opened,
    retry: false,
    staleTime: Infinity,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const details = personal.data;

  return (
    <section
      aria-labelledby="personal-heading"
      className="flex flex-col gap-3 border-t pt-4"
    >
      <h3
        ref={heading}
        id="personal-heading"
        tabIndex={-1}
        className="rounded-sm text-sm font-semibold text-primary outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        Personal details
      </h3>
      {!opened ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <Button
            variant="outline"
            aria-describedby="personal-notice"
            onClick={() => {
              // This button goes away, so keep the keyboard in place.
              heading.current?.focus();
              setOpened(true);
            }}
          >
            <Eye />
            Show personal details
          </Button>
          <p id="personal-notice" className="text-sm text-muted-foreground">
            Opening this is recorded.
          </p>
        </div>
      ) : personal.isFetching && !details ? (
        <div role="status" aria-label="Loading personal details">
          <Skeleton className="h-32 w-full" />
        </div>
      ) : !details ? (
        <p role="alert" className="text-sm text-destructive">
          {personal.error instanceof ApiError
            ? personal.error.message
            : 'Could not load the personal details.'}{' '}
          <Button variant="link" onClick={() => void personal.refetch()}>
            Try again
          </Button>
        </p>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            {isSelf
              ? 'Only you and HR can see these.'
              : 'Private. Only HR and this person can see these.'}
          </p>
          {details.updatedAt === null ? (
            <p className="text-sm">Nothing has been filled in yet.</p>
          ) : (
            PERSONAL_GROUPS.map(({ title, fields }) => (
              <div key={title} className="flex flex-col gap-3 pt-1">
                <h4 className="text-sm font-medium">{title}</h4>
                <dl className="grid gap-4 break-words whitespace-pre-line sm:grid-cols-2">
                  {fields.map((field) => (
                    <Detail key={field.name} label={field.label}>
                      {show(field, details)}
                    </Detail>
                  ))}
                </dl>
              </div>
            ))
          )}
          {edit && (
            <Button
              variant="outline"
              className="self-start"
              onClick={() => setEditing(true)}
            >
              <Pencil />
              {details.updatedAt === null
                ? 'Add personal details'
                : 'Edit personal details'}
            </Button>
          )}
          {edit && editing && (
            <PersonalDetailsForm
              employee={employee}
              isSelf={isSelf}
              edit={edit}
              details={details}
              onClose={() => setEditing(false)}
            />
          )}
        </>
      )}
    </section>
  );
}
