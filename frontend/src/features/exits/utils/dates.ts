const campusDate = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'Asia/Kolkata',
});

/** The college date of a moment, e.g. 1 Aug 2026. */
export const showInstant = (iso: string) => campusDate.format(new Date(iso));
