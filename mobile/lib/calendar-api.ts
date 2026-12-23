import { apiFetch } from './session';

export interface MobileCalendarDay {
  id: string;
  date: string;
  dayType: string;
  title: string | null;
  description: string | null;
  isWorkingDay: boolean;
  appliesToEmployeeType: string | null;
}

export interface MobileCalendarOverview {
  currentAcademicYear: {
    id: string;
    name: string;
    startDate: string;
    endDate: string;
  } | null;
  currentSemester: {
    id: string;
    name: string;
    type: string;
    startDate: string;
    endDate: string;
  } | null;
  semesterWorkingDays: number;
  upcomingHolidays: MobileCalendarDay[];
  upcomingAcademicEvents: MobileCalendarDay[];
  restrictedHolidaysCount: number;
}

export interface MobileRestrictedHoliday {
  id: string;
  name: string;
  date: string;
  active: boolean;
  annualYear: string;
  eligibleEmployeeTypes: string | null;
  description: string | null;
}

export async function fetchMobileCalendarOverview(): Promise<MobileCalendarOverview> {
  const response = await apiFetch('/academic-calendar/overview');
  if (!response.ok) throw new Error('Could not load the academic calendar.');
  const overview =
    (await response.json()) as Partial<MobileCalendarOverview> | null;
  if (
    !overview ||
    !Array.isArray(overview.upcomingHolidays) ||
    !Array.isArray(overview.upcomingAcademicEvents) ||
    typeof overview.semesterWorkingDays !== 'number'
  ) {
    throw new Error('Unexpected academic calendar response.');
  }
  return overview as MobileCalendarOverview;
}

export async function getCalendarOverview(): Promise<MobileCalendarOverview> {
  const res = await apiFetch('/academic-calendar/overview');
  if (!res.ok) {
    throw new Error(`Could not load academic calendar (${res.status}).`);
  }
  return (await res.json()) as MobileCalendarOverview;
}

export interface UpcomingCalendarItem {
  id: string;
  date: string;
  title: string;
  badge: string;
  dayType: string;
  isWorkingDay: boolean;
}

const DAY_TYPE_BADGE: Record<string, string> = {
  PUBLIC_HOLIDAY: 'Holiday',
  RESTRICTED_HOLIDAY: 'Restricted',
  EXAMINATION: 'Exam',
  VACATION: 'Vacation',
  ACADEMIC_EVENT: 'Academic',
  INSTITUTIONAL_EVENT: 'Event',
};

export function formatCalendarBadge(dayType: string): string {
  return DAY_TYPE_BADGE[dayType] ?? dayType.replaceAll('_', ' ');
}

export function mergeUpcomingCalendarItems(
  overview: MobileCalendarOverview | null | undefined,
): UpcomingCalendarItem[] {
  if (!overview) return [];
  const combined = [
    ...(overview.upcomingAcademicEvents ?? []),
    ...(overview.upcomingHolidays ?? []),
  ];
  const seen = new Set<string>();
  const items: UpcomingCalendarItem[] = [];
  for (const day of combined) {
    if (!day?.id || seen.has(day.id)) continue;
    seen.add(day.id);
    items.push({
      id: day.id,
      date: day.date,
      title: day.title?.trim() || formatCalendarBadge(day.dayType),
      badge: formatCalendarBadge(day.dayType),
      dayType: day.dayType,
      isWorkingDay: day.isWorkingDay,
    });
  }
  items.sort((a, b) => a.date.localeCompare(b.date));
  return items;
}

export async function fetchMobileCalendarDays(
  monthStr?: string,
): Promise<MobileCalendarDay[]> {
  const query = monthStr ? `?month=${monthStr}&pageSize=100` : '?pageSize=100';
  const response = await apiFetch(`/academic-calendar${query}`);
  if (!response.ok) throw new Error('Could not load calendar entries.');
  const body = (await response.json()) as { data?: unknown } | null;
  if (!Array.isArray(body?.data))
    throw new Error('Unexpected calendar entries response.');
  return body.data as MobileCalendarDay[];
}

export async function fetchMobileRestrictedHolidays(): Promise<
  MobileRestrictedHoliday[]
> {
  const response = await apiFetch('/restricted-holidays');
  if (!response.ok) throw new Error('Could not load restricted holidays.');
  const holidays: unknown = await response.json();
  if (!Array.isArray(holidays))
    throw new Error('Unexpected restricted holidays response.');
  return holidays as MobileRestrictedHoliday[];
}
