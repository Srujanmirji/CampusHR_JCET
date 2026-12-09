import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ArrowUpRight, UsersRound, LayoutGrid } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { navigation } from '@/data/navigation';
import { SearchInput } from '@/components/shared/SearchInput';
import { EmptyState } from '@/components/shared/EmptyState';
import { useCan } from '@/features/auth/hooks/useCan';
import { listEmployees } from '@/features/employees/api/employees';

const MAX_RESULTS = 7;
const EMPLOYEE_SEARCH_DELAY_MS = 300;

export function GlobalSearch() {
  const [query, setQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [focused, setFocused] = useState(false);
  const can = useCan();
  const canSearchEmployees = can('employee.read');
  const search = query.trim();
  const moduleSearch = search.toLocaleLowerCase();
  const shouldSearchEmployees =
    focused && canSearchEmployees && search.length >= 2;
  const searchIsCurrent = search === debouncedSearch;
  useEffect(() => {
    const timer = setTimeout(
      () => setDebouncedSearch(search),
      EMPLOYEE_SEARCH_DELAY_MS,
    );
    return () => clearTimeout(timer);
  }, [search]);
  const employees = useQuery({
    queryKey: ['employees', 'global-search', debouncedSearch],
    queryFn: () =>
      listEmployees({
        search: debouncedSearch,
        page: 1,
        pageSize: MAX_RESULTS,
        status: 'ACTIVE',
      }),
    enabled: shouldSearchEmployees && searchIsCurrent,
    retry: false,
  });
  const loadingEmployees =
    shouldSearchEmployees && (!searchIsCurrent || employees.isPending);
  const employeeSearchFailed =
    shouldSearchEmployees && searchIsCurrent && employees.isError;
  const employeeResults =
    shouldSearchEmployees && searchIsCurrent
      ? (employees.data?.data ?? [])
      : [];
  const results = search
    ? [
        ...employeeResults.map((employee) => ({
          id: employee.id,
          label: `${employee.firstName} ${employee.lastName}`,
          detail: `${employee.department.name} · Employee`,
          path: `/employees?${new URLSearchParams({ employee: employee.id })}`,
          icon: UsersRound,
        })),
        ...navigation
          .filter(
            (item) =>
              can(item.permission) &&
              item.label.toLowerCase().includes(moduleSearch),
          )
          .map((item) => ({
            id: item.path,
            label: item.label,
            detail: 'Module',
            path: item.path,
            icon: LayoutGrid,
          })),
      ].slice(0, MAX_RESULTS)
    : [];
  const needsMoreCharacters = canSearchEmployees && search.length === 1;
  const label = canSearchEmployees
    ? 'Search employees and modules'
    : 'Search modules';
  return (
    <div
      className="global-search"
      onFocus={() => setFocused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget))
          setFocused(false);
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          setQuery('');
          event.stopPropagation();
        }
      }}
    >
      <SearchInput
        id="global-search"
        label={label}
        placeholder={`${label}...`}
        value={query}
        onChange={(value) => setQuery(value.slice(0, 100))}
      />
      <span role="status" className="sr-only">
        {focused && search && !loadingEmployees
          ? `${results.length} results`
          : ''}
      </span>
      <AnimatePresence mode="wait">
        {focused && search && (
          <motion.div
            key="results"
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="search-results"
          >
            <p className="search-results-label">Search CampusHR</p>
            {loadingEmployees && (
              <p role="status" className="search-results-label">
                Searching employees…
              </p>
            )}
            {employeeSearchFailed && (
              <p role="alert" className="search-results-label">
                Could not search employees. Try again shortly.
              </p>
            )}
            {needsMoreCharacters && (
              <p className="search-results-label">
                Enter at least two characters to search employees.
              </p>
            )}
            {results.length > 0 && (
              <ul>
                {results.map(({ id, label, detail, path, icon: Icon }) => (
                  <li key={id}>
                    <Link
                      to={path}
                      onClick={() => {
                        setQuery('');
                        setFocused(false);
                      }}
                    >
                      <Icon aria-hidden="true" />
                      <span>
                        <strong>{label}</strong>
                        <small>{detail}</small>
                      </span>
                      <ArrowUpRight aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {!results.length &&
              !loadingEmployees &&
              !employeeSearchFailed &&
              !needsMoreCharacters && (
                <EmptyState
                  title="No matching results"
                  description={
                    canSearchEmployees
                      ? 'Try an employee name or module.'
                      : 'Try a module name, e.g. Leave.'
                  }
                  actionLabel="Clear search"
                  onAction={() => setQuery('')}
                />
              )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
