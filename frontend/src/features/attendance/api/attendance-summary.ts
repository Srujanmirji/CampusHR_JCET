import type { AttendanceRecord } from './attendance';

type Page<T> = {
  data: T[];
  meta: { page: number; total: number; totalPages: number };
};

export async function collectAttendancePages<T extends { id: string }>(
  fetchPage: (page: number) => Promise<Page<T>>,
  signal?: AbortSignal,
): Promise<T[]> {
  const rows = new Map<string, T>();
  let expected: Page<T>['meta'] | undefined;
  let pageNumber = 1;

  do {
    signal?.throwIfAborted();
    const { data, meta } = await fetchPage(pageNumber);
    signal?.throwIfAborted();
    expected ??= meta;
    if (
      meta.page !== pageNumber ||
      meta.total !== expected.total ||
      meta.totalPages !== expected.totalPages
    ) {
      throw new Error('Attendance changed while loading. Please try again.');
    }
    for (const row of data) rows.set(row.id, row);
    pageNumber++;
  } while (pageNumber <= expected.totalPages);

  if (rows.size !== expected.total) {
    throw new Error('Attendance records could not be loaded completely.');
  }
  return Array.from(rows.values());
}

export function summarizeAttendance(rows: Pick<AttendanceRecord, 'status'>[]) {
  let present = 0;
  let absent = 0;
  let onLeave = 0;
  let late = 0;
  let halfDay = 0;
  for (const { status } of rows) {
    if (status === 'PRESENT' || status === 'LATE') present++;
    if (status === 'LATE') late++;
    if (status === 'ABSENT') absent++;
    if (status === 'ON_LEAVE') onLeave++;
    if (status === 'HALF_DAY') halfDay++;
  }
  const total = rows.length;
  // Match the executive report's rate over recorded punches.
  const rate = total
    ? Math.round(((present + halfDay * 0.5) / total) * 1000) / 10
    : null;
  return { present, absent, onLeave, late, halfDay, total, rate };
}

export function attendanceWeek(date: string) {
  const start = new Date(`${date}T00:00:00.000Z`);
  start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, index) =>
    new Date(start.getTime() + index * 86_400_000).toISOString().slice(0, 10),
  );
}
