import { z } from 'zod';

export const MAX_REPORT_RANGE_DAYS = 366;
const DAY_MS = 86_400_000;

export function reportRangeDays(from: string, to: string): number {
  const start = Date.parse(`${from}T00:00:00.000Z`);
  const end = Date.parse(`${to}T00:00:00.000Z`);
  return Math.floor((end - start) / DAY_MS) + 1;
}

export const reportQuerySchema = z
  .object({
    from: z.iso.date().optional(),
    to: z.iso.date().optional(),
    departmentId: z.coerce.number().int().positive().optional(),
    format: z.enum(['json', 'csv']).default('json'),
  })
  .refine(({ from, to }) => !from || !to || from <= to, {
    path: ['to'],
    message: 'To date must be on or after from date.',
  })
  .refine(
    ({ from, to }) =>
      !from || !to || reportRangeDays(from, to) <= MAX_REPORT_RANGE_DAYS,
    {
      path: ['to'],
      message: `Date range cannot exceed ${MAX_REPORT_RANGE_DAYS} days.`,
    },
  );

export type ReportQuery = z.infer<typeof reportQuerySchema>;
