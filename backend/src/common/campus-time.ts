/**
 * JCET runs on India Standard Time (UTC+05:30, no daylight saving). Attendance
 * days and policy hours are campus wall-clock times, so compute them here.
 */
const CAMPUS_OFFSET_MS = 330 * 60_000;

/** The campus calendar day of an instant (or a `YYYY-MM-DD` date), as that date's UTC midnight. */
export function campusDay(value?: string | Date): Date {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value))
    return new Date(`${value}T00:00:00Z`);
  const instant = value ? new Date(value) : new Date();
  const campus = new Date(instant.getTime() + CAMPUS_OFFSET_MS);
  return new Date(
    Date.UTC(
      campus.getUTCFullYear(),
      campus.getUTCMonth(),
      campus.getUTCDate(),
    ),
  );
}

/** The instant a campus wall-clock time ("HH:MM" plus minutes) occurs on a campus day. */
export function campusTime(day: Date, hhmm: string, plusMinutes = 0): Date {
  const [hours, minutes] = hhmm.split(':').map(Number);
  return new Date(
    day.getTime() +
      ((hours ?? 0) * 60 + (minutes ?? 0) + plusMinutes) * 60_000 -
      CAMPUS_OFFSET_MS,
  );
}
