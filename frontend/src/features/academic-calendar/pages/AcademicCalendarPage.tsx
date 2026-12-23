import { useQuery } from '@tanstack/react-query';
import { usePendingAction } from '@/lib/usePendingAction';
import { PageHeader } from '@/components/shared/PageHeader';
import { PageTransition } from '@/components/shared/PageTransition';
import { WorkflowDialog } from '@/components/shared/WorkflowDialog';
import { Button } from '@/components/ui/button';
import { DialogTitle } from '@/components/ui/dialog';
import React, { useState, useMemo } from 'react';
import {
  Plus,
  ChevronLeft,
  ChevronRight,
  Filter,
  Sparkles,
  CheckCircle2,
  XCircle,
  Settings2,
  Trash2,
  List,
  Grid,
  Check,
  Layers,
  CalendarRange,
} from 'lucide-react';
import { useCan } from '@/features/auth/hooks/useCan';
import {
  type CalendarDay,
  type CalendarDayType,
  fetchCalendarOverview,
  fetchAcademicYears,
  fetchSemesters,
  fetchCalendarDays,
  createCalendarDay,
  createCalendarRange,
  deleteCalendarDay,
  createAcademicYear,
  setCurrentAcademicYear,
  createSemester,
  setCurrentSemester,
  fetchRestrictedHolidays,
  createRestrictedHoliday,
  fetchWeeklyPatterns,
  updateWeeklyPatterns,
} from '../api/academicCalendar';

const DAY_TYPE_CONFIG: Record<
  CalendarDayType,
  {
    label: string;
    badgeClass: string;
    borderClass: string;
    bgClass: string;
    textClass: string;
  }
> = {
  WORKING_DAY: {
    label: 'Working Day',
    badgeClass: 'bg-muted text-foreground border-border',
    borderClass: 'border-border',
    bgClass: 'bg-muted/60',
    textClass: 'text-foreground',
  },
  WEEKLY_OFF: {
    label: 'Weekly Off',
    badgeClass: 'bg-muted text-muted-foreground border-border',
    borderClass: 'border-border',
    bgClass: 'bg-muted/60',
    textClass: 'text-muted-foreground',
  },
  PUBLIC_HOLIDAY: {
    label: 'Public Holiday',
    badgeClass: 'bg-negative-surface text-negative-ink border-negative-ink/25',
    borderClass: 'border-negative-ink/25',
    bgClass: 'bg-negative-surface/70',
    textClass: 'text-negative-ink',
  },
  RESTRICTED_HOLIDAY: {
    label: 'Restricted Holiday',
    badgeClass: 'bg-warning-surface text-warning-ink border-warning-ink/25',
    borderClass: 'border-warning-ink/25',
    bgClass: 'bg-warning-surface/70',
    textClass: 'text-warning-ink',
  },
  VACATION: {
    label: 'Vacation',
    badgeClass: 'bg-interactive-surface text-interactive border-interactive/25',
    borderClass: 'border-interactive/25',
    bgClass: 'bg-interactive-surface/70',
    textClass: 'text-interactive',
  },
  EXAMINATION: {
    label: 'Examination',
    badgeClass: 'bg-interactive-surface text-interactive border-interactive/25',
    borderClass: 'border-interactive/25',
    bgClass: 'bg-interactive-surface/70',
    textClass: 'text-interactive',
  },
  INSTITUTIONAL_EVENT: {
    label: 'Institutional Event',
    badgeClass: 'bg-positive-surface text-positive-ink border-positive-ink/25',
    borderClass: 'border-positive-ink/25',
    bgClass: 'bg-positive-surface/70',
    textClass: 'text-positive-ink',
  },
  ACADEMIC_EVENT: {
    label: 'Academic Event',
    badgeClass: 'bg-interactive-surface text-interactive border-interactive/25',
    borderClass: 'border-interactive/25',
    bgClass: 'bg-interactive-surface/70',
    textClass: 'text-interactive',
  },
  SPECIAL_WORKING_DAY: {
    label: 'Special Working Day',
    badgeClass: 'bg-positive-surface text-positive-ink border-positive-ink/25',
    borderClass: 'border-positive-ink/25',
    bgClass: 'bg-positive-surface/70',
    textClass: 'text-positive-ink',
  },
};

export default function AcademicCalendarPage() {
  const { pending: actionPending, run: runAction } = usePendingAction();
  const can = useCan();
  const canManage = can('academic_calendar.manage');

  const [activeTab, setActiveTab] = useState<
    'calendar' | 'list' | 'holidays' | 'academic_years' | 'weekly_pattern'
  >('calendar');
  const [actionError, setError] = useState<string | null>(null);

  // Month navigation for Calendar View
  const [currentDate, setCurrentDate] = useState(() => new Date());
  const [typeFilter, setTypeFilter] = useState<string>('ALL');

  // Modals
  const [showAddSingleModal, setShowAddSingleModal] = useState(false);
  const [showAddRangeModal, setShowAddRangeModal] = useState(false);
  const [showAddYearModal, setShowAddYearModal] = useState(false);
  const [showAddSemesterModal, setShowAddSemesterModal] = useState(false);
  const [showAddRhModal, setShowAddRhModal] = useState(false);
  const [selectedDay, setSelectedDay] = useState<CalendarDay | null>(null);

  // Form states
  const [singleForm, setSingleForm] = useState({
    date: new Date().toISOString().split('T')[0]!,
    academicYearId: '',
    semesterId: '',
    dayType: 'PUBLIC_HOLIDAY' as CalendarDayType,
    title: '',
    description: '',
    isWorkingDay: false,
    appliesToEmployeeType: 'ALL',
  });

  const [rangeForm, setRangeForm] = useState({
    startDate: '',
    endDate: '',
    academicYearId: '',
    semesterId: '',
    dayType: 'VACATION' as CalendarDayType,
    title: '',
    description: '',
    isWorkingDay: false,
    appliesToEmployeeType: 'ALL',
  });

  const [yearForm, setYearForm] = useState({
    name: '',
    startDate: '',
    endDate: '',
    isCurrent: false,
  });

  const [semesterForm, setSemesterForm] = useState({
    academicYearId: '',
    name: '',
    type: 'ODD' as 'ODD' | 'EVEN',
    startDate: '',
    endDate: '',
    teachingStartDate: '',
    teachingEndDate: '',
    examStartDate: '',
    examEndDate: '',
    isCurrent: false,
  });

  const [rhForm, setRhForm] = useState({
    name: '',
    date: new Date().toISOString().split('T')[0]!,
    annualYear: '',
    eligibleEmployeeTypes: 'ALL',
    description: '',
  });

  const calendarQuery = useQuery({
    queryKey: ['academic-calendar', 'workspace'],
    queryFn: async () => {
      const [
        overview,
        academicYears,
        semesters,
        restrictedHolidays,
        weeklyPatterns,
      ] = await Promise.all([
        fetchCalendarOverview(),
        fetchAcademicYears(),
        fetchSemesters(),
        fetchRestrictedHolidays(),
        fetchWeeklyPatterns(),
      ]);
      return {
        overview,
        academicYears,
        semesters,
        restrictedHolidays,
        weeklyPatterns,
      };
    },
  });
  const {
    overview,
    academicYears = [],
    semesters = [],
    restrictedHolidays = [],
    weeklyPatterns = [],
  } = calendarQuery.data ?? {};
  const loading = calendarQuery.isPending;
  const calendarError = calendarQuery.isError;
  const loadData = calendarQuery.refetch;
  const defaultYear =
    academicYears.find((entry) => entry.isCurrent) ?? academicYears[0];

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();
  const monthKey = `${year}-${String(month + 1).padStart(2, '0')}`;
  const monthQuery = useQuery({
    queryKey: ['academic-calendar', 'month', monthKey],
    queryFn: async () => {
      const first = await fetchCalendarDays({ month: monthKey, pageSize: 200 });
      const pageCount = Math.ceil(first.meta.total / first.meta.pageSize);
      const records = [...first.data];
      for (let page = 2; page <= pageCount; page++) {
        const next = await fetchCalendarDays({
          month: monthKey,
          page,
          pageSize: 200,
        });
        records.push(...next.data);
      }
      return records;
    },
  });
  const calendarDays = monthQuery.data;
  const firstDayOfMonth = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const prevMonth = () => {
    setCurrentDate(new Date(year, month - 1, 1));
  };

  const nextMonth = () => {
    setCurrentDate(new Date(year, month + 1, 1));
  };

  const goToToday = () => {
    setCurrentDate(new Date());
  };

  // Day map for fast lookup
  const dayMap = useMemo(() => {
    const map = new Map<string, CalendarDay>();
    for (const d of calendarDays ?? []) {
      const dateStr = d.date.split('T')[0]!;
      map.set(dateStr, d);
    }
    return map;
  }, [calendarDays]);

  const handleCreateSingle = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await createCalendarDay({
        ...singleForm,
        academicYearId: singleForm.academicYearId || defaultYear?.id || '',
        semesterId: singleForm.semesterId || null,
      });
      setShowAddSingleModal(false);
      setSingleForm((prev) => ({ ...prev, title: '', description: '' }));
      await loadData();
      await monthQuery.refetch();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Failed to create calendar entry',
      );
    }
  };

  const handleCreateRange = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await createCalendarRange({
        ...rangeForm,
        academicYearId: rangeForm.academicYearId || defaultYear?.id || '',
        semesterId: rangeForm.semesterId || null,
      });
      setShowAddRangeModal(false);
      setRangeForm((prev) => ({
        ...prev,
        title: '',
        description: '',
        startDate: '',
        endDate: '',
      }));
      await loadData();
      await monthQuery.refetch();
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to create date-range entry',
      );
    }
  };

  const handleCreateYear = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await createAcademicYear(yearForm);
      setShowAddYearModal(false);
      await loadData();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Failed to create academic year',
      );
    }
  };

  const handleCreateSemester = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await createSemester({
        ...semesterForm,
        academicYearId: semesterForm.academicYearId || defaultYear?.id || '',
        teachingStartDate: semesterForm.teachingStartDate || null,
        teachingEndDate: semesterForm.teachingEndDate || null,
        examStartDate: semesterForm.examStartDate || null,
        examEndDate: semesterForm.examEndDate || null,
      });
      setShowAddSemesterModal(false);
      await loadData();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Failed to create semester',
      );
    }
  };

  const handleCreateRh = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await createRestrictedHoliday({
        ...rhForm,
        annualYear: rhForm.annualYear || defaultYear?.name || '',
      });
      setShowAddRhModal(false);
      setRhForm((prev) => ({ ...prev, name: '', description: '' }));
      await loadData();
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to create restricted holiday',
      );
    }
  };

  const handleDeleteDay = async (id: string) => {
    if (!confirm('Are you sure you want to delete this calendar entry?'))
      return;
    try {
      await deleteCalendarDay(id);
      setSelectedDay(null);
      await loadData();
      await monthQuery.refetch();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Failed to delete calendar day',
      );
    }
  };

  const handleToggleWeeklyPattern = async (
    dayOfWeek: number,
    currentStatus: boolean,
  ) => {
    const updated = weeklyPatterns.map((p) =>
      p.dayOfWeek === dayOfWeek ? { ...p, isWorkingDay: !currentStatus } : p,
    );
    try {
      await updateWeeklyPatterns(updated);
      await loadData();
      await monthQuery.refetch();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Failed to update weekly pattern',
      );
    }
  };

  const monthNames = [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ];

  return (
    <PageTransition>
      <div className="min-w-0 space-y-6">
        <PageHeader
          title="Academic Calendar"
          description="Manage academic years, semesters, holidays, and institutional working days."
          action={
            canManage ? (
              <div className="flex flex-wrap items-center gap-2">
                <Button onClick={() => setShowAddSingleModal(true)}>
                  <Plus className="size-4" />
                  Add Event / Holiday
                </Button>
                <Button
                  variant="outline"
                  onClick={() => setShowAddRangeModal(true)}
                >
                  <CalendarRange className="size-4" />
                  Date-Range Entry
                </Button>
              </div>
            ) : undefined
          }
        />

        {loading && <p role="status">Loading calendar overview…</p>}
        {calendarError && (
          <div className="flex flex-wrap items-center gap-2">
            <p role="alert">Could not refresh the calendar overview.</p>
            <button
              type="button"
              className="min-h-11 underline"
              onClick={() => void loadData()}
            >
              Retry overview
            </button>
          </div>
        )}
        {actionError && (
          <p role="alert" className="text-sm">
            {actionError}
          </p>
        )}

        {/* Tabs */}
        <div className="border-b border-border">
          <nav className="flex flex-wrap gap-x-6">
            <button
              onClick={() => setActiveTab('calendar')}
              className={`py-3 text-sm font-medium border-b-2 transition-colors flex items-center gap-1.5 ${
                activeTab === 'calendar'
                  ? 'border-interactive text-interactive'
                  : 'border-transparent text-muted-foreground hover:text-foreground'
              }`}
            >
              <Grid className="w-4 h-4" />
              Calendar View
            </button>
            <button
              onClick={() => setActiveTab('list')}
              className={`py-3 text-sm font-medium border-b-2 transition-colors flex items-center gap-1.5 ${
                activeTab === 'list'
                  ? 'border-interactive text-interactive'
                  : 'border-transparent text-muted-foreground hover:text-foreground'
              }`}
            >
              <List className="w-4 h-4" />
              List View
            </button>
            <button
              onClick={() => setActiveTab('holidays')}
              className={`py-3 text-sm font-medium border-b-2 transition-colors flex items-center gap-1.5 ${
                activeTab === 'holidays'
                  ? 'border-interactive text-interactive'
                  : 'border-transparent text-muted-foreground hover:text-foreground'
              }`}
            >
              <Sparkles className="w-4 h-4" />
              Holiday & RH Master
            </button>
            <button
              onClick={() => setActiveTab('academic_years')}
              className={`py-3 text-sm font-medium border-b-2 transition-colors flex items-center gap-1.5 ${
                activeTab === 'academic_years'
                  ? 'border-interactive text-interactive'
                  : 'border-transparent text-muted-foreground hover:text-foreground'
              }`}
            >
              <Layers className="w-4 h-4" />
              Academic Years & Semesters
            </button>
            {canManage && (
              <button
                onClick={() => setActiveTab('weekly_pattern')}
                className={`py-3 text-sm font-medium border-b-2 transition-colors flex items-center gap-1.5 ${
                  activeTab === 'weekly_pattern'
                    ? 'border-interactive text-interactive'
                    : 'border-transparent text-muted-foreground hover:text-foreground'
                }`}
              >
                <Settings2 className="w-4 h-4" />
                Weekly Working Rules
              </button>
            )}
          </nav>
        </div>

        {(activeTab === 'calendar' || activeTab === 'list') && (
          <>
            {monthQuery.isPending && (
              <p role="status">Loading configured dates…</p>
            )}
            {monthQuery.isError && (
              <div className="flex flex-wrap items-center gap-2">
                <p role="alert">
                  {calendarDays
                    ? 'Showing previously loaded dates. Refresh failed.'
                    : 'Configured dates are unavailable.'}
                </p>
                <button
                  type="button"
                  className="min-h-11 underline"
                  onClick={() => void monthQuery.refetch()}
                >
                  Retry dates
                </button>
              </div>
            )}
          </>
        )}

        {/* TAB 1: CALENDAR VIEW */}
        {activeTab === 'calendar' && (
          <div className="space-y-4">
            {/* Controls & Filters */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-card p-3.5 rounded-xl border border-border">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={prevMonth}
                  className="grid size-11 place-items-center rounded-lg border border-border hover:bg-muted text-muted-foreground"
                  title="Previous Month"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  onClick={goToToday}
                  className="min-h-11 px-3 text-xs font-medium border border-border rounded-lg hover:bg-muted text-foreground"
                >
                  Today
                </button>
                <button
                  onClick={nextMonth}
                  className="grid size-11 place-items-center rounded-lg border border-border hover:bg-muted text-muted-foreground"
                  title="Next Month"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <h2 className="text-base font-semibold text-foreground ml-2">
                  {monthNames[month]} {year}
                </h2>
              </div>

              <label className="flex min-w-0 items-center gap-2">
                <Filter className="w-4 h-4 text-muted-foreground" />
                <select
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value)}
                  aria-label="Filter events by day type"
                  className="min-h-11 min-w-0 text-xs border border-border rounded-lg px-2.5 bg-card text-foreground focus:outline-ring"
                >
                  <option value="ALL">All Event Types</option>
                  <option value="PUBLIC_HOLIDAY">Public Holidays</option>
                  <option value="RESTRICTED_HOLIDAY">
                    Restricted Holidays
                  </option>
                  <option value="VACATION">Vacations</option>
                  <option value="EXAMINATION">Examinations</option>
                  <option value="INSTITUTIONAL_EVENT">
                    Institutional Events
                  </option>
                  <option value="ACADEMIC_EVENT">Academic Events</option>
                  <option value="SPECIAL_WORKING_DAY">
                    Special Working Days
                  </option>
                  <option value="WORKING_DAY">Regular Working Days</option>
                </select>
              </label>
            </div>

            <ul
              aria-label="Configured dates this month"
              className="divide-y divide-border rounded-lg border bg-card md:hidden"
            >
              {calendarDays
                ?.filter(
                  (day) => typeFilter === 'ALL' || day.dayType === typeFilter,
                )
                .map((day) => {
                  const date = day.date.slice(0, 10);
                  const label = DAY_TYPE_CONFIG[day.dayType].label;
                  return (
                    <li key={day.id}>
                      <button
                        type="button"
                        className="grid min-h-11 w-full grid-cols-[auto_minmax(0,1fr)] items-center gap-3 px-3 py-2 text-left"
                        onClick={() => setSelectedDay(day)}
                      >
                        <time
                          dateTime={date}
                          className="text-xs text-muted-foreground tabular-nums"
                        >
                          {date}
                        </time>
                        <span className="min-w-0 break-words text-sm font-medium">
                          {day.title || label}
                          {day.title && (
                            <span className="block text-xs font-normal text-muted-foreground">
                              {label}
                            </span>
                          )}
                        </span>
                      </button>
                    </li>
                  );
                })}
              {calendarDays &&
                !calendarDays.some(
                  (day) => typeFilter === 'ALL' || day.dayType === typeFilter,
                ) && (
                  <li className="p-3 text-sm text-muted-foreground">
                    No configured dates match this filter.
                  </li>
                )}
            </ul>

            {/* Month Grid */}
            <div className="hidden min-w-0 bg-card rounded-xl border border-border md:block">
              {/* Weekday headers */}
              <div className="grid grid-cols-7 border-b border-border bg-muted/70 text-center py-2.5 text-xs font-semibold text-muted-foreground">
                <span className="text-negative-ink">Sun</span>
                <span>Mon</span>
                <span>Tue</span>
                <span>Wed</span>
                <span>Thu</span>
                <span>Fri</span>
                <span>Sat</span>
              </div>

              {/* Days grid */}
              <div className="grid grid-cols-7 auto-rows-fr divide-x divide-y divide-slate-200">
                {/* Empty padding cells for start of month */}
                {Array.from({ length: firstDayOfMonth }).map((_, i) => (
                  <div
                    key={`empty-${i}`}
                    className="min-h-[105px] bg-muted/30 p-2 text-muted-foreground select-none"
                  />
                ))}

                {/* Real month days */}
                {Array.from({ length: daysInMonth }).map((_, i) => {
                  const dayNum = i + 1;
                  const mStr = String(month + 1).padStart(2, '0');
                  const dStr = String(dayNum).padStart(2, '0');
                  const fullDateStr = `${year}-${mStr}-${dStr}`;
                  const entry = dayMap.get(fullDateStr);
                  const isSunday = new Date(year, month, dayNum).getDay() === 0;

                  // Determine classification
                  const weekday = new Date(year, month, dayNum).getDay();
                  const pattern = weeklyPatterns.find(
                    (item) => item.dayOfWeek === weekday,
                  );
                  const displayType =
                    entry?.dayType ??
                    (pattern
                      ? pattern.isWorkingDay
                        ? 'WORKING_DAY'
                        : 'WEEKLY_OFF'
                      : undefined);

                  const config = DAY_TYPE_CONFIG[displayType ?? 'WORKING_DAY'];

                  // Filter check
                  const isFilteredOut =
                    typeFilter !== 'ALL' && displayType !== typeFilter;

                  return (
                    <div
                      key={fullDateStr}
                      className={`min-h-[105px] min-w-0 p-2 transition-colors relative flex flex-col justify-between ${
                        entry
                          ? `${config.bgClass} cursor-pointer hover:ring-1 hover:ring-indigo-400`
                          : 'bg-card hover:bg-muted/60'
                      } ${isFilteredOut ? 'opacity-30' : ''}`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1">
                        <span
                          className={`text-xs font-semibold ${
                            isSunday ? 'text-negative-ink' : 'text-foreground'
                          }`}
                        >
                          {dayNum}
                        </span>
                        {entry && (
                          <span
                            className={`max-w-full break-words text-[10px] px-1 rounded font-medium border ${config.badgeClass}`}
                          >
                            {config.label}
                          </span>
                        )}
                      </div>

                      {entry && (
                        <button
                          type="button"
                          onClick={() => entry && setSelectedDay(entry)}
                          aria-label={`View ${entry.title || config.label} on ${fullDateStr}`}
                          className="absolute inset-0 z-10 rounded-sm focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-ring"
                        />
                      )}
                      {/* Entry Title or Details */}
                      {entry ? (
                        <div className="mt-1">
                          <p
                            className={`text-xs font-medium truncate ${config.textClass}`}
                          >
                            {entry.title || config.label}
                          </p>
                          {entry.description && (
                            <p className="text-[10px] text-muted-foreground truncate">
                              {entry.description}
                            </p>
                          )}
                          <div className="mt-1 flex items-center gap-1 text-[10px]">
                            {entry.isWorkingDay ? (
                              <span className="text-positive-ink font-medium inline-flex items-center gap-0.5">
                                <CheckCircle2 className="w-2.5 h-2.5" /> Working
                              </span>
                            ) : (
                              <span className="text-negative-ink font-medium inline-flex items-center gap-0.5">
                                <XCircle className="w-2.5 h-2.5" /> Off
                              </span>
                            )}
                          </div>
                        </div>
                      ) : (
                        <div className="mt-auto text-[10px] text-muted-foreground">
                          {pattern
                            ? pattern.isWorkingDay
                              ? 'Working'
                              : 'Weekly Off'
                            : '—'}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: LIST VIEW */}
        {activeTab === 'list' && (
          <div className="bg-card rounded-xl border border-border overflow-hidden shadow-xs">
            <div className="p-4 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h3 className="text-sm font-semibold text-foreground">
                Configured Calendar Dates{' '}
                {calendarDays && `(${calendarDays.length})`}
              </h3>
              <span className="text-xs text-muted-foreground">
                Filtered for {monthNames[month]} {year}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-muted/75 border-b border-border text-muted-foreground font-semibold">
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Type</th>
                    <th className="py-3 px-4">Title</th>
                    <th className="py-3 px-4">Working Status</th>
                    <th className="py-3 px-4">Scope</th>
                    <th className="py-3 px-4">Source</th>
                    {canManage && (
                      <th className="py-3 px-4 text-right">Actions</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {calendarDays?.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="py-8 text-center text-muted-foreground italic"
                      >
                        No custom calendar days created for this month.
                      </td>
                    </tr>
                  ) : (
                    calendarDays?.map((d) => {
                      const cfg =
                        DAY_TYPE_CONFIG[d.dayType] ||
                        DAY_TYPE_CONFIG.WORKING_DAY;
                      return (
                        <tr
                          key={d.id}
                          className="hover:bg-muted/70 transition-colors"
                        >
                          <td className="py-3 px-4 font-mono font-medium text-foreground">
                            {d.date.split('T')[0]}
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`inline-flex px-2 py-0.5 rounded text-[11px] font-medium border ${cfg.badgeClass}`}
                            >
                              {cfg.label}
                            </span>
                          </td>
                          <td className="py-3 px-4 font-medium text-foreground">
                            {d.title ?? '—'}
                          </td>
                          <td className="py-3 px-4">
                            {d.isWorkingDay ? (
                              <span className="inline-flex items-center gap-1 text-positive-ink font-medium">
                                <CheckCircle2 className="w-3.5 h-3.5" /> Working
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-negative-ink font-medium">
                                <XCircle className="w-3.5 h-3.5" /> Non-Working
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-muted-foreground">
                            {d.department
                              ? d.department.code
                              : d.appliesToEmployeeType || 'Institution-wide'}
                          </td>
                          <td className="py-3 px-4 text-muted-foreground font-mono text-[10px]">
                            {d.source}
                          </td>
                          {canManage && (
                            <td className="py-3 px-4 text-right">
                              <button
                                onClick={() => handleDeleteDay(d.id)}
                                className="text-muted-foreground hover:text-negative-ink p-1 rounded"
                                title="Delete"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          )}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 3: HOLIDAY & RH MASTER */}
        {activeTab === 'holidays' && (
          <div className="space-y-6">
            {/* Restricted Holiday Master */}
            <div className="bg-card rounded-xl border border-border overflow-hidden shadow-xs">
              <div className="p-4 border-b border-border flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-foreground">
                    Restricted Holidays (RH Master)
                  </h3>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Selectable annual restricted holidays for faculty and staff
                    leave allotment.
                  </p>
                </div>
                {canManage && (
                  <button
                    onClick={() => setShowAddRhModal(true)}
                    className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary/90"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Restricted Holiday
                  </button>
                )}
              </div>

              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-muted/75 border-b border-border text-muted-foreground font-semibold">
                    <th className="py-3 px-4">Holiday Name</th>
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Academic Year</th>
                    <th className="py-3 px-4">Eligible Staff Category</th>
                    <th className="py-3 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {restrictedHolidays.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="py-6 text-center text-muted-foreground italic"
                      >
                        No restricted holidays currently declared.
                      </td>
                    </tr>
                  ) : (
                    restrictedHolidays.map((rh) => (
                      <tr key={rh.id} className="hover:bg-muted/70">
                        <td className="py-3 px-4 font-medium text-foreground">
                          {rh.name}
                        </td>
                        <td className="py-3 px-4 font-mono text-muted-foreground">
                          {rh.date.split('T')[0]}
                        </td>
                        <td className="py-3 px-4 text-muted-foreground">
                          {rh.annualYear}
                        </td>
                        <td className="py-3 px-4">
                          <span className="px-2 py-0.5 rounded text-[11px] bg-muted text-foreground">
                            {rh.eligibleEmployeeTypes || 'ALL'}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          {rh.active ? (
                            <span className="inline-flex items-center gap-1 text-positive-ink font-medium">
                              <CheckCircle2 className="w-3.5 h-3.5" /> Active
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-muted-foreground">
                              <XCircle className="w-3.5 h-3.5" /> Inactive
                            </span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 4: ACADEMIC YEARS & SEMESTERS */}
        {activeTab === 'academic_years' && (
          <div className="space-y-6">
            {/* Academic Years List */}
            <div className="bg-card rounded-xl border border-border overflow-hidden shadow-xs">
              <div className="p-4 border-b border-border flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-foreground">
                    Academic Years
                  </h3>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Configure institutional annual cycle and active academic
                    year.
                  </p>
                </div>
                {canManage && (
                  <button
                    onClick={() => setShowAddYearModal(true)}
                    className="px-3 py-1.5 text-xs font-medium text-primary-foreground bg-primary hover:bg-primary/90 rounded-lg transition-colors inline-flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Academic Year
                  </button>
                )}
              </div>

              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-muted/75 border-b border-border text-muted-foreground font-semibold">
                    <th className="py-3 px-4">Year Name</th>
                    <th className="py-3 px-4">Start Date</th>
                    <th className="py-3 px-4">End Date</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Current Year</th>
                    {canManage && (
                      <th className="py-3 px-4 text-right">Actions</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {academicYears.map((ay) => (
                    <tr key={ay.id} className="hover:bg-muted/70">
                      <td className="py-3 px-4 font-bold text-foreground">
                        {ay.name}
                      </td>
                      <td className="py-3 px-4 font-mono text-muted-foreground">
                        {ay.startDate.split('T')[0]}
                      </td>
                      <td className="py-3 px-4 font-mono text-muted-foreground">
                        {ay.endDate.split('T')[0]}
                      </td>
                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-positive-surface text-positive-ink border border-positive-ink/25">
                          {ay.status}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        {ay.isCurrent ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-interactive-surface text-interactive border border-interactive/25">
                            <Check className="w-3 h-3" /> Active Current
                          </span>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>
                      {canManage && (
                        <td className="py-3 px-4 text-right">
                          {!ay.isCurrent && (
                            <button
                              onClick={async () => {
                                await setCurrentAcademicYear(ay.id);
                                await loadData();
                              }}
                              className="px-2 py-1 text-[11px] font-medium border border-border rounded hover:bg-muted text-foreground"
                            >
                              Mark Current
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Semesters List */}
            <div className="bg-card rounded-xl border border-border overflow-hidden shadow-xs">
              <div className="p-4 border-b border-border flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-foreground">
                    Semesters
                  </h3>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Odd/Even terms, teaching schedules and exam periods.
                  </p>
                </div>
                {canManage && (
                  <button
                    onClick={() => setShowAddSemesterModal(true)}
                    className="px-3 py-1.5 text-xs font-medium text-primary-foreground bg-primary hover:bg-primary/90 rounded-lg transition-colors inline-flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Semester
                  </button>
                )}
              </div>

              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-muted/75 border-b border-border text-muted-foreground font-semibold">
                    <th className="py-3 px-4">Semester Name</th>
                    <th className="py-3 px-4">Type</th>
                    <th className="py-3 px-4">Term Dates</th>
                    <th className="py-3 px-4">Teaching Period</th>
                    <th className="py-3 px-4">Exam Period</th>
                    <th className="py-3 px-4">Current Term</th>
                    {canManage && (
                      <th className="py-3 px-4 text-right">Actions</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {semesters.map((s) => (
                    <tr key={s.id} className="hover:bg-muted/70">
                      <td className="py-3 px-4 font-medium text-foreground">
                        {s.name}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                            s.type === 'ODD'
                              ? 'bg-warning-surface text-warning-ink border border-warning-ink/25'
                              : 'bg-interactive-surface text-interactive border border-interactive/25'
                          }`}
                        >
                          {s.type}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono text-muted-foreground">
                        {s.startDate.split('T')[0]} to {s.endDate.split('T')[0]}
                      </td>
                      <td className="py-3 px-4 text-muted-foreground font-mono text-[11px]">
                        {s.teachingStartDate && s.teachingEndDate
                          ? `${s.teachingStartDate.split('T')[0]} to ${s.teachingEndDate.split('T')[0]}`
                          : '—'}
                      </td>
                      <td className="py-3 px-4 text-muted-foreground font-mono text-[11px]">
                        {s.examStartDate && s.examEndDate
                          ? `${s.examStartDate.split('T')[0]} to ${s.examEndDate.split('T')[0]}`
                          : '—'}
                      </td>
                      <td className="py-3 px-4">
                        {s.isCurrent ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-positive-surface text-positive-ink border border-positive-ink/25">
                            <Check className="w-3 h-3" /> Current Term
                          </span>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>
                      {canManage && (
                        <td className="py-3 px-4 text-right">
                          {!s.isCurrent && (
                            <button
                              onClick={async () => {
                                await setCurrentSemester(s.id);
                                await loadData();
                              }}
                              className="px-2 py-1 text-[11px] font-medium border border-border rounded hover:bg-muted text-foreground"
                            >
                              Mark Current
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 5: WEEKLY WORKING RULES */}
        {activeTab === 'weekly_pattern' && canManage && (
          <div className="bg-card rounded-xl border border-border overflow-hidden shadow-xs p-6 max-w-2xl">
            <h3 className="text-base font-semibold text-foreground">
              Institutional Weekly Working Pattern
            </h3>
            <p className="text-xs text-muted-foreground mt-1">
              Configure default working days vs weekly offs for the institution.
              Special Working Days and Public Holidays override this pattern
              automatically.
            </p>

            <div className="mt-5 divide-y divide-slate-100 border border-border rounded-xl overflow-hidden">
              {weeklyPatterns.map((p) => (
                <div
                  key={p.dayOfWeek}
                  className="flex items-center justify-between p-3.5 hover:bg-muted/60"
                >
                  <div>
                    <span className="text-sm font-semibold text-foreground">
                      {p.dayName}
                    </span>
                    <p className="text-xs text-muted-foreground">
                      {p.description ||
                        (p.isWorkingDay
                          ? 'Regular working day'
                          : 'Official institutional weekly off')}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      handleToggleWeeklyPattern(p.dayOfWeek, p.isWorkingDay)
                    }
                    className={`px-3 py-1 text-xs font-semibold rounded-lg border transition-colors ${
                      p.isWorkingDay
                        ? 'bg-positive-surface text-positive-ink border-positive-ink/25 hover:bg-positive-surface'
                        : 'bg-negative-surface text-negative-ink border-negative-ink/25 hover:bg-negative-surface'
                    }`}
                  >
                    {p.isWorkingDay ? 'Working Day' : 'Weekly Off'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-lg border bg-card p-4 xl:grid-cols-4">
          <div className="min-w-0">
            <dt className="text-sm text-muted-foreground">Academic year</dt>
            <dd className="font-semibold">
              {overview?.currentAcademicYear?.name ?? '—'}
            </dd>
            {overview?.currentAcademicYear && (
              <dd className="text-xs text-muted-foreground">
                {overview.currentAcademicYear.startDate.slice(0, 10)} to{' '}
                {overview.currentAcademicYear.endDate.slice(0, 10)}
              </dd>
            )}
          </div>
          <div className="min-w-0">
            <dt className="text-sm text-muted-foreground">Semester</dt>
            <dd className="font-semibold">
              {overview?.currentSemester?.name ?? '—'}
            </dd>
            {overview?.currentSemester && (
              <dd className="text-xs text-muted-foreground">
                {overview.currentSemester.startDate.slice(0, 10)} to{' '}
                {overview.currentSemester.endDate.slice(0, 10)}
              </dd>
            )}
          </div>
          <div className="min-w-0">
            <dt className="text-sm text-muted-foreground">
              Working days this term
            </dt>
            <dd className="font-semibold tabular-nums">
              {overview?.currentSemester ? overview.semesterWorkingDays : '—'}
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-sm text-muted-foreground">
              Restricted holidays
            </dt>
            <dd className="font-semibold tabular-nums">
              {overview?.restrictedHolidaysCount ?? '—'}
            </dd>
          </div>
        </dl>

        <div className="grid gap-4 md:grid-cols-2">
          {[
            {
              heading: 'Upcoming holidays',
              entries: overview?.upcomingHolidays,
              empty: 'No holidays scheduled in the next 30 days.',
            },
            {
              heading: 'Upcoming events and exams',
              entries: overview?.upcomingAcademicEvents,
              empty: 'No academic events or exams listed.',
            },
          ].map(({ heading, entries, empty }) => (
            <section key={heading} className="min-w-0 border-t pt-3">
              <h2 className="font-semibold">{heading}</h2>
              {entries?.length ? (
                <ul className="mt-1 divide-y">
                  {entries.map((day) => (
                    <li
                      key={day.id}
                      className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 py-2 text-sm"
                    >
                      <span className="break-words">
                        {day.title || DAY_TYPE_CONFIG[day.dayType].label}
                      </span>
                      <time
                        dateTime={day.date.slice(0, 10)}
                        className="text-muted-foreground tabular-nums"
                      >
                        {day.date.slice(0, 10)}
                      </time>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1 text-sm text-muted-foreground">
                  {entries ? empty : loading ? 'Loading…' : 'Unavailable'}
                </p>
              )}
            </section>
          ))}
        </div>

        {/* MODAL: ADD SINGLE DAY ENTRY */}
        {showAddSingleModal && (
          <WorkflowDialog
            error={actionError}
            busy={actionPending}
            onDismiss={() => setShowAddSingleModal(false)}
            className="p-6 sm:max-w-md"
          >
            <DialogTitle className="text-base font-semibold">
              Add Calendar Entry
            </DialogTitle>
            <p className="text-xs text-muted-foreground mt-1">
              Declare a holiday, event, or special working day.
            </p>

            <form
              aria-busy={actionPending}
              onSubmit={(event) => {
                event.preventDefault();
                void runAction(() => handleCreateSingle(event));
              }}
              className="mt-4 space-y-3.5"
            >
              <div>
                <label
                  htmlFor="academic-calendar-field-1"
                  className="block text-xs font-medium text-foreground"
                >
                  Date *
                </label>
                <input
                  id="academic-calendar-field-1"
                  type="date"
                  required
                  value={singleForm.date}
                  onChange={(e) =>
                    setSingleForm({ ...singleForm, date: e.target.value })
                  }
                  className="mt-1 w-full text-xs border border-border rounded-lg p-2 focus:ring-1 focus:ring-ring"
                />
              </div>

              <div>
                <label
                  htmlFor="academic-calendar-field-2"
                  className="block text-xs font-medium text-foreground"
                >
                  Day Classification *
                </label>
                <select
                  id="academic-calendar-field-2"
                  value={singleForm.dayType}
                  onChange={(e) => {
                    const dt = e.target.value as CalendarDayType;
                    let isWorking = singleForm.isWorkingDay;
                    if (dt === 'SPECIAL_WORKING_DAY') isWorking = true;
                    if (dt === 'PUBLIC_HOLIDAY' || dt === 'WEEKLY_OFF')
                      isWorking = false;
                    setSingleForm({
                      ...singleForm,
                      dayType: dt,
                      isWorkingDay: isWorking,
                    });
                  }}
                  className="mt-1 w-full text-xs border border-border rounded-lg p-2 bg-card focus:ring-1 focus:ring-ring"
                >
                  <option value="PUBLIC_HOLIDAY">
                    Public Holiday (Non-working)
                  </option>
                  <option value="RESTRICTED_HOLIDAY">
                    Restricted Holiday (Elective)
                  </option>
                  <option value="SPECIAL_WORKING_DAY">
                    Special Working Day (Overrides weekly off)
                  </option>
                  <option value="INSTITUTIONAL_EVENT">
                    Institutional Event
                  </option>
                  <option value="ACADEMIC_EVENT">Academic Event</option>
                  <option value="EXAMINATION">Examination</option>
                  <option value="VACATION">Vacation</option>
                  <option value="WEEKLY_OFF">Weekly Off</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="academic-calendar-field-3"
                  className="block text-xs font-medium text-foreground"
                >
                  Title / Name *
                </label>
                <input
                  id="academic-calendar-field-3"
                  type="text"
                  required
                  placeholder="e.g. Kannada Rajyotsava, Internal Assessment"
                  value={singleForm.title}
                  onChange={(e) =>
                    setSingleForm({ ...singleForm, title: e.target.value })
                  }
                  className="mt-1 w-full text-xs border border-border rounded-lg p-2 focus:ring-1 focus:ring-ring"
                />
              </div>

              <div>
                <label
                  htmlFor="academic-calendar-field-4"
                  className="block text-xs font-medium text-foreground"
                >
                  Description
                </label>
                <textarea
                  id="academic-calendar-field-4"
                  rows={2}
                  placeholder="Additional context or VTU notification ref..."
                  value={singleForm.description}
                  onChange={(e) =>
                    setSingleForm({
                      ...singleForm,
                      description: e.target.value,
                    })
                  }
                  className="mt-1 w-full text-xs border border-border rounded-lg p-2 focus:ring-1 focus:ring-ring"
                />
              </div>

              <div className="flex items-center justify-between p-2.5 rounded-lg border border-border bg-muted">
                <span className="text-xs font-medium text-foreground">
                  Is Working Day?
                </span>
                <input
                  type="checkbox"
                  checked={singleForm.isWorkingDay}
                  disabled={
                    singleForm.dayType === 'PUBLIC_HOLIDAY' ||
                    singleForm.dayType === 'SPECIAL_WORKING_DAY'
                  }
                  onChange={(e) =>
                    setSingleForm({
                      ...singleForm,
                      isWorkingDay: e.target.checked,
                    })
                  }
                  className="rounded text-interactive focus:ring-ring h-4 w-4"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-border">
                <button
                  type="button"
                  onClick={() => setShowAddSingleModal(false)}
                  className="px-3 py-1.5 text-xs font-medium border border-border rounded-lg text-muted-foreground hover:bg-muted"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionPending}
                  className="px-4 py-1.5 text-xs font-medium text-primary-foreground bg-primary hover:bg-primary/90 rounded-lg shadow-sm"
                >
                  Save Entry
                </button>
              </div>
            </form>
          </WorkflowDialog>
        )}

        {/* MODAL: ADD DATE-RANGE ENTRY */}
        {showAddRangeModal && (
          <WorkflowDialog
            error={actionError}
            busy={actionPending}
            onDismiss={() => setShowAddRangeModal(false)}
            className="p-6 sm:max-w-md"
          >
            <DialogTitle className="text-base font-semibold">
              Date-Range Calendar Entry
            </DialogTitle>
            <p className="text-xs text-muted-foreground mt-1">
              Configure vacations, exam periods, or institutional closures.
            </p>

            <form
              aria-busy={actionPending}
              onSubmit={(event) => {
                event.preventDefault();
                void runAction(() => handleCreateRange(event));
              }}
              className="mt-4 space-y-3.5"
            >
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label
                    htmlFor="academic-calendar-field-5"
                    className="block text-xs font-medium text-foreground"
                  >
                    Start Date *
                  </label>
                  <input
                    id="academic-calendar-field-5"
                    type="date"
                    required
                    value={rangeForm.startDate}
                    onChange={(e) =>
                      setRangeForm({ ...rangeForm, startDate: e.target.value })
                    }
                    className="mt-1 w-full text-xs border border-border rounded-lg p-2 focus:ring-1 focus:ring-ring"
                  />
                </div>
                <div>
                  <label
                    htmlFor="academic-calendar-field-6"
                    className="block text-xs font-medium text-foreground"
                  >
                    End Date *
                  </label>
                  <input
                    id="academic-calendar-field-6"
                    type="date"
                    required
                    value={rangeForm.endDate}
                    onChange={(e) =>
                      setRangeForm({ ...rangeForm, endDate: e.target.value })
                    }
                    className="mt-1 w-full text-xs border border-border rounded-lg p-2 focus:ring-1 focus:ring-ring"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="academic-calendar-field-7"
                  className="block text-xs font-medium text-foreground"
                >
                  Type *
                </label>
                <select
                  id="academic-calendar-field-7"
                  value={rangeForm.dayType}
                  onChange={(e) =>
                    setRangeForm({
                      ...rangeForm,
                      dayType: e.target.value as CalendarDayType,
                    })
                  }
                  className="mt-1 w-full text-xs border border-border rounded-lg p-2 bg-card focus:ring-1 focus:ring-ring"
                >
                  <option value="VACATION">
                    Vacation (e.g. Mid-term / Winter)
                  </option>
                  <option value="EXAMINATION">Examination Period</option>
                  <option value="INSTITUTIONAL_EVENT">
                    Institutional Closure / Event
                  </option>
                  <option value="ACADEMIC_EVENT">Academic Period</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="academic-calendar-field-8"
                  className="block text-xs font-medium text-foreground"
                >
                  Title *
                </label>
                <input
                  id="academic-calendar-field-8"
                  type="text"
                  required
                  placeholder="e.g. Semester Vacation, VTU Semester Exams"
                  value={rangeForm.title}
                  onChange={(e) =>
                    setRangeForm({ ...rangeForm, title: e.target.value })
                  }
                  className="mt-1 w-full text-xs border border-border rounded-lg p-2 focus:ring-1 focus:ring-ring"
                />
              </div>

              <div className="flex items-center justify-between p-2.5 rounded-lg border border-border bg-muted">
                <span className="text-xs font-medium text-foreground">
                  Is Working Period?
                </span>
                <input
                  type="checkbox"
                  checked={rangeForm.isWorkingDay}
                  onChange={(e) =>
                    setRangeForm({
                      ...rangeForm,
                      isWorkingDay: e.target.checked,
                    })
                  }
                  className="rounded text-interactive focus:ring-ring h-4 w-4"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-border">
                <button
                  type="button"
                  onClick={() => setShowAddRangeModal(false)}
                  className="px-3 py-1.5 text-xs font-medium border border-border rounded-lg text-muted-foreground hover:bg-muted"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionPending}
                  className="px-4 py-1.5 text-xs font-medium text-primary-foreground bg-primary hover:bg-primary/90 rounded-lg shadow-sm"
                >
                  Create Range Entries
                </button>
              </div>
            </form>
          </WorkflowDialog>
        )}

        {/* MODAL: ADD ACADEMIC YEAR */}
        {showAddYearModal && (
          <WorkflowDialog
            error={actionError}
            busy={actionPending}
            onDismiss={() => setShowAddYearModal(false)}
            className="p-6 sm:max-w-md"
          >
            <DialogTitle className="text-base font-semibold">
              Create Academic Year
            </DialogTitle>
            <p className="text-xs text-muted-foreground mt-1">
              Define institutional cycle.
            </p>

            <form
              aria-busy={actionPending}
              onSubmit={(event) => {
                event.preventDefault();
                void runAction(() => handleCreateYear(event));
              }}
              className="mt-4 space-y-3.5"
            >
              <div>
                <label
                  htmlFor="academic-calendar-field-9"
                  className="block text-xs font-medium text-foreground"
                >
                  Year Name *
                </label>
                <input
                  id="academic-calendar-field-9"
                  type="text"
                  required
                  placeholder="e.g. 2026–27"
                  value={yearForm.name}
                  onChange={(e) =>
                    setYearForm({ ...yearForm, name: e.target.value })
                  }
                  className="mt-1 w-full text-xs border border-border rounded-lg p-2 focus:ring-1 focus:ring-ring"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label
                    htmlFor="academic-calendar-field-10"
                    className="block text-xs font-medium text-foreground"
                  >
                    Start Date *
                  </label>
                  <input
                    id="academic-calendar-field-10"
                    type="date"
                    required
                    value={yearForm.startDate}
                    onChange={(e) =>
                      setYearForm({ ...yearForm, startDate: e.target.value })
                    }
                    className="mt-1 w-full text-xs border border-border rounded-lg p-2 focus:ring-1 focus:ring-ring"
                  />
                </div>
                <div>
                  <label
                    htmlFor="academic-calendar-field-11"
                    className="block text-xs font-medium text-foreground"
                  >
                    End Date *
                  </label>
                  <input
                    id="academic-calendar-field-11"
                    type="date"
                    required
                    value={yearForm.endDate}
                    onChange={(e) =>
                      setYearForm({ ...yearForm, endDate: e.target.value })
                    }
                    className="mt-1 w-full text-xs border border-border rounded-lg p-2 focus:ring-1 focus:ring-ring"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="markCurYear"
                  checked={yearForm.isCurrent}
                  onChange={(e) =>
                    setYearForm({ ...yearForm, isCurrent: e.target.checked })
                  }
                  className="rounded text-interactive focus:ring-ring h-4 w-4"
                />
                <label
                  htmlFor="markCurYear"
                  className="text-xs font-medium text-foreground"
                >
                  Mark as current active academic year
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-border">
                <button
                  type="button"
                  onClick={() => setShowAddYearModal(false)}
                  className="px-3 py-1.5 text-xs font-medium border border-border rounded-lg text-muted-foreground hover:bg-muted"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionPending}
                  className="px-4 py-1.5 text-xs font-medium text-primary-foreground bg-primary hover:bg-primary/90 rounded-lg shadow-sm"
                >
                  Create Year
                </button>
              </div>
            </form>
          </WorkflowDialog>
        )}

        {/* MODAL: ADD SEMESTER */}
        {showAddSemesterModal && (
          <WorkflowDialog
            error={actionError}
            busy={actionPending}
            onDismiss={() => setShowAddSemesterModal(false)}
            className="p-6 sm:max-w-md"
          >
            <DialogTitle className="text-base font-semibold">
              Create Semester
            </DialogTitle>
            <p className="text-xs text-muted-foreground mt-1">
              Configure Odd/Even semester dates.
            </p>

            <form
              aria-busy={actionPending}
              onSubmit={(event) => {
                event.preventDefault();
                void runAction(() => handleCreateSemester(event));
              }}
              className="mt-4 space-y-3.5"
            >
              <div>
                <label
                  htmlFor="academic-calendar-field-12"
                  className="block text-xs font-medium text-foreground"
                >
                  Semester Name *
                </label>
                <input
                  id="academic-calendar-field-12"
                  type="text"
                  required
                  placeholder="e.g. Odd Semester 2026–27"
                  value={semesterForm.name}
                  onChange={(e) =>
                    setSemesterForm({ ...semesterForm, name: e.target.value })
                  }
                  className="mt-1 w-full text-xs border border-border rounded-lg p-2 focus:ring-1 focus:ring-ring"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label
                    htmlFor="academic-calendar-field-13"
                    className="block text-xs font-medium text-foreground"
                  >
                    Type *
                  </label>
                  <select
                    id="academic-calendar-field-13"
                    value={semesterForm.type}
                    onChange={(e) =>
                      setSemesterForm({
                        ...semesterForm,
                        type: e.target.value as 'ODD' | 'EVEN',
                      })
                    }
                    className="mt-1 w-full text-xs border border-border rounded-lg p-2 bg-card focus:ring-1 focus:ring-ring"
                  >
                    <option value="ODD">Odd Semester</option>
                    <option value="EVEN">Even Semester</option>
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="academic-calendar-field-14"
                    className="block text-xs font-medium text-foreground"
                  >
                    Academic Year *
                  </label>
                  <select
                    id="academic-calendar-field-14"
                    value={semesterForm.academicYearId || defaultYear?.id || ''}
                    onChange={(e) =>
                      setSemesterForm({
                        ...semesterForm,
                        academicYearId: e.target.value,
                      })
                    }
                    className="mt-1 w-full text-xs border border-border rounded-lg p-2 bg-card focus:ring-1 focus:ring-ring"
                  >
                    {academicYears.map((ay) => (
                      <option key={ay.id} value={ay.id}>
                        {ay.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label
                    htmlFor="academic-calendar-field-15"
                    className="block text-xs font-medium text-foreground"
                  >
                    Start Date *
                  </label>
                  <input
                    id="academic-calendar-field-15"
                    type="date"
                    required
                    value={semesterForm.startDate}
                    onChange={(e) =>
                      setSemesterForm({
                        ...semesterForm,
                        startDate: e.target.value,
                      })
                    }
                    className="mt-1 w-full text-xs border border-border rounded-lg p-2"
                  />
                </div>
                <div>
                  <label
                    htmlFor="academic-calendar-field-16"
                    className="block text-xs font-medium text-foreground"
                  >
                    End Date *
                  </label>
                  <input
                    id="academic-calendar-field-16"
                    type="date"
                    required
                    value={semesterForm.endDate}
                    onChange={(e) =>
                      setSemesterForm({
                        ...semesterForm,
                        endDate: e.target.value,
                      })
                    }
                    className="mt-1 w-full text-xs border border-border rounded-lg p-2"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="markCurSem"
                  checked={semesterForm.isCurrent}
                  onChange={(e) =>
                    setSemesterForm({
                      ...semesterForm,
                      isCurrent: e.target.checked,
                    })
                  }
                  className="rounded text-interactive focus:ring-ring h-4 w-4"
                />
                <label
                  htmlFor="markCurSem"
                  className="text-xs font-medium text-foreground"
                >
                  Mark as active current semester
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-border">
                <button
                  type="button"
                  onClick={() => setShowAddSemesterModal(false)}
                  className="px-3 py-1.5 text-xs font-medium border border-border rounded-lg text-muted-foreground hover:bg-muted"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionPending}
                  className="px-4 py-1.5 text-xs font-medium text-primary-foreground bg-primary hover:bg-primary/90 rounded-lg shadow-sm"
                >
                  Create Semester
                </button>
              </div>
            </form>
          </WorkflowDialog>
        )}

        {/* MODAL: ADD RESTRICTED HOLIDAY */}
        {showAddRhModal && (
          <WorkflowDialog
            error={actionError}
            busy={actionPending}
            onDismiss={() => setShowAddRhModal(false)}
            className="p-6 sm:max-w-md"
          >
            <DialogTitle className="text-base font-semibold">
              Add Restricted Holiday (RH)
            </DialogTitle>
            <p className="text-xs text-muted-foreground mt-1">
              Declare an elective holiday in the institutional master.
            </p>

            <form
              aria-busy={actionPending}
              onSubmit={(event) => {
                event.preventDefault();
                void runAction(() => handleCreateRh(event));
              }}
              className="mt-4 space-y-3.5"
            >
              <div>
                <label
                  htmlFor="academic-calendar-field-17"
                  className="block text-xs font-medium text-foreground"
                >
                  Holiday Name *
                </label>
                <input
                  id="academic-calendar-field-17"
                  type="text"
                  required
                  placeholder="e.g. Varamahalakshmi Vrata, Muharram"
                  value={rhForm.name}
                  onChange={(e) =>
                    setRhForm({ ...rhForm, name: e.target.value })
                  }
                  className="mt-1 w-full text-xs border border-border rounded-lg p-2 focus:ring-1 focus:ring-ring"
                />
              </div>

              <div>
                <label
                  htmlFor="academic-calendar-field-18"
                  className="block text-xs font-medium text-foreground"
                >
                  Date *
                </label>
                <input
                  id="academic-calendar-field-18"
                  type="date"
                  required
                  value={rhForm.date}
                  onChange={(e) =>
                    setRhForm({ ...rhForm, date: e.target.value })
                  }
                  className="mt-1 w-full text-xs border border-border rounded-lg p-2 focus:ring-1 focus:ring-ring"
                />
              </div>

              <div>
                <label
                  htmlFor="academic-calendar-field-19"
                  className="block text-xs font-medium text-foreground"
                >
                  Eligible Staff Category
                </label>
                <select
                  id="academic-calendar-field-19"
                  value={rhForm.eligibleEmployeeTypes}
                  onChange={(e) =>
                    setRhForm({
                      ...rhForm,
                      eligibleEmployeeTypes: e.target.value,
                    })
                  }
                  className="mt-1 w-full text-xs border border-border rounded-lg p-2 bg-card"
                >
                  <option value="ALL">All Employees</option>
                  <option value="TEACHING">Teaching Staff Only</option>
                  <option value="NON_TEACHING">Non-Teaching Staff Only</option>
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-border">
                <button
                  type="button"
                  onClick={() => setShowAddRhModal(false)}
                  className="px-3 py-1.5 text-xs font-medium border border-border rounded-lg text-muted-foreground hover:bg-muted"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionPending}
                  className="rounded-lg bg-primary px-4 py-1.5 text-xs font-medium text-primary-foreground shadow-sm hover:bg-primary/90"
                >
                  Save Restricted Holiday
                </button>
              </div>
            </form>
          </WorkflowDialog>
        )}

        {/* MODAL: DAY DETAIL / EDIT */}
        {selectedDay && (
          <WorkflowDialog
            error={actionError}
            busy={actionPending}
            onDismiss={() => setSelectedDay(null)}
            className="p-6 sm:max-w-md"
          >
            <div className="flex items-start justify-between">
              <div>
                <span
                  className={`inline-flex px-2 py-0.5 rounded text-[11px] font-semibold border ${DAY_TYPE_CONFIG[selectedDay.dayType]?.badgeClass || ''}`}
                >
                  {DAY_TYPE_CONFIG[selectedDay.dayType]?.label ||
                    selectedDay.dayType}
                </span>
                <DialogTitle className="text-lg font-bold mt-2">
                  {selectedDay.title ?? 'No Title'}
                </DialogTitle>
                <p className="text-xs font-mono text-muted-foreground mt-0.5">
                  {selectedDay.date.split('T')[0]}
                </p>
              </div>
              <button
                onClick={() => setSelectedDay(null)}
                className="text-muted-foreground hover:text-muted-foreground p-1 rounded"
              >
                ✕
              </button>
            </div>

            <div className="mt-4 space-y-2.5 text-xs border-t border-border pt-3">
              <div className="flex justify-between">
                <span className="text-muted-foreground">
                  Working Day Status:
                </span>
                <span
                  className={`font-semibold ${selectedDay.isWorkingDay ? 'text-positive-ink' : 'text-negative-ink'}`}
                >
                  {selectedDay.isWorkingDay ? 'Working Day' : 'Non-Working Day'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Scope:</span>
                <span className="text-foreground">
                  {selectedDay.department?.name ||
                    selectedDay.appliesToEmployeeType ||
                    'Institution-wide'}
                </span>
              </div>
              {selectedDay.description && (
                <div className="mt-2 p-2 bg-muted rounded text-muted-foreground">
                  {selectedDay.description}
                </div>
              )}
            </div>

            {canManage && (
              <div className="mt-5 pt-3 border-t border-border flex justify-between">
                <button
                  onClick={() => handleDeleteDay(selectedDay.id)}
                  className="px-3 py-1.5 text-xs font-medium text-negative-ink bg-negative-surface hover:bg-negative-surface rounded-lg inline-flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Delete Entry
                </button>
                <button
                  onClick={() => setSelectedDay(null)}
                  className="px-3 py-1.5 text-xs font-medium border border-border rounded-lg text-foreground hover:bg-muted"
                >
                  Close
                </button>
              </div>
            )}
          </WorkflowDialog>
        )}
      </div>
    </PageTransition>
  );
}
