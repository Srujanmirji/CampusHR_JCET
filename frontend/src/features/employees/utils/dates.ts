const dateFormat = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

/** Shows a `YYYY-MM-DD` date, e.g. 1 Aug 2026. */
export const showDate = (date: string) =>
  dateFormat.format(new Date(`${date}T00:00:00Z`));

/** Today at the college, as `YYYY-MM-DD`. */
export const campusToday = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(
    new Date(),
  );
