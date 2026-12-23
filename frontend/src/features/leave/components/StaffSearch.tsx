import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Field, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import {
  listEmployees,
  type Employee,
} from '@/features/employees/api/employees';

const MAX_RESULTS = 6;
const MIN_LETTERS = 2;
const SEARCH_DELAY_MS = 300;

const describe = (employee: Employee) =>
  `${employee.employeeCode} · ${employee.department.name}`;

/** Finds one active staff member by name, email or employee ID. */
export function StaffSearch({
  value,
  onChange,
}: {
  value: Employee | null;
  onChange: (employee: Employee | null) => void;
}) {
  const [text, setText] = useState('');
  const [search, setSearch] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const changeButton = useRef<HTMLButtonElement>(null);
  const moveFocus = useRef(false);
  const typed = text.trim();
  const isLongEnough = typed.length >= MIN_LETTERS;

  useEffect(() => {
    const timer = setTimeout(() => setSearch(typed), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [typed]);

  // Choosing or changing removes the focused button, so focus its replacement.
  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    (value ? changeButton : input).current?.focus();
  }, [value]);

  const staff = useQuery({
    queryKey: ['employees', 'staff-search', search],
    queryFn: () =>
      listEmployees({
        search,
        status: 'ACTIVE',
        page: 1,
        pageSize: MAX_RESULTS,
      }),
    enabled: !value && isLongEnough && search === typed,
  });

  const choose = (employee: Employee | null) => {
    moveFocus.current = true;
    setText('');
    onChange(employee);
  };

  if (value) {
    return (
      <Field>
        <span className="text-sm font-medium">Staff member</span>
        <div className="flex items-center justify-between gap-3 rounded-lg border px-3 py-1">
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-foreground">
              {value.firstName} {value.lastName}
            </p>
            <p className="truncate text-muted-foreground">{describe(value)}</p>
          </div>
          <Button
            ref={changeButton}
            type="button"
            variant="ghost"
            aria-label={`Change staff member, now ${value.firstName} ${value.lastName}`}
            onClick={() => choose(null)}
          >
            Change
          </Button>
        </div>
      </Field>
    );
  }

  const isLoading = isLongEnough && (search !== typed || staff.isPending);
  const results = staff.data?.data ?? [];
  const status = !isLongEnough
    ? 'Type at least 2 letters, then choose from the list.'
    : isLoading
      ? 'Searching…'
      : staff.isError
        ? ''
        : results.length === 0
          ? 'No active staff match. Try another name or employee ID.'
          : staff.data!.meta.total > results.length
            ? `Showing ${results.length} of ${staff.data!.meta.total}. Type more to narrow it down.`
            : `${results.length} found. Choose one.`;

  return (
    <Field>
      <FieldLabel htmlFor="staff-search">Staff member</FieldLabel>
      <Input
        ref={input}
        id="staff-search"
        className="min-h-11"
        type="search"
        autoComplete="off"
        placeholder="Name, email or employee ID"
        maxLength={100}
        value={text}
        aria-describedby="staff-search-status"
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          // Enter would submit the form before anyone is chosen.
          if (event.key === 'Enter') event.preventDefault();
        }}
      />
      <p
        id="staff-search-status"
        role="status"
        className="text-muted-foreground empty:hidden"
      >
        {status}
      </p>
      {isLongEnough && !isLoading && staff.isError && (
        <div role="alert" className="flex items-center justify-between gap-3">
          <span className="text-destructive">Couldn’t search staff.</span>
          <Button
            type="button"
            variant="outline"
            onClick={() => void staff.refetch()}
          >
            Try again
          </Button>
        </div>
      )}
      {isLongEnough && !isLoading && results.length > 0 && (
        <ul
          aria-label="Matching staff"
          className="divide-y overflow-hidden rounded-lg border"
        >
          {results.map((employee) => (
            <li key={employee.id}>
              <Button
                type="button"
                variant="ghost"
                className="h-auto w-full flex-col items-start gap-0 rounded-none px-3 py-1.5 text-left focus-visible:ring-inset"
                onClick={() => choose(employee)}
              >
                <span className="max-w-full truncate">
                  {employee.firstName} {employee.lastName}
                </span>
                <span className="max-w-full truncate text-xs font-normal text-muted-foreground">
                  {describe(employee)}
                </span>
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Field>
  );
}
