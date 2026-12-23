/** One CSV cell. Text that a spreadsheet would read as a formula stays text. */
export function escapeCsvCell(
  value: string | number | null | undefined,
): string {
  if (value === null || value === undefined) return '';
  const raw = String(value);
  const safe = /^[\s]*[=+\-@\t\r\n]/.test(raw) ? `'${raw}` : raw;
  return /[,"\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}
