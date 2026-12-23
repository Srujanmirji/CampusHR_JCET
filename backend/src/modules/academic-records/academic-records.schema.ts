import { z } from 'zod';
import { campusDay } from '../../common/campus-time.js';

const EARLIEST_YEAR = 1950;
const DAY_MS = 86_400_000;
const HOURS_PER_DAY = 24;
const year = z
  .number()
  .int()
  .min(EARLIEST_YEAR)
  .refine((value) => value <= new Date().getUTCFullYear() + 1, {
    message: 'Year cannot be in the future.',
  });
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((value) => value || null);

export const qualificationSchema = z.object({
  degree: z.string().trim().min(2).max(120),
  specialization: optionalText(120),
  institution: z.string().trim().min(2).max(200),
  year,
});

export const publicationSchema = z.object({
  title: z.string().trim().min(3).max(300),
  type: z.enum(['JOURNAL', 'CONFERENCE', 'BOOK_CHAPTER', 'PATENT']),
  venue: z.string().trim().min(2).max(200),
  year,
  url: optionalText(500).refine(
    (value) => value === null || /^https?:\/\//i.test(value),
    { message: 'Link must start with http:// or https://' },
  ),
});

const trainingDate = z.iso
  .date()
  .refine((value) => value >= `${EARLIEST_YEAR}-01-01`, {
    message: `Date must be ${EARLIEST_YEAR} or later.`,
  });

export const trainingSchema = z
  .object({
    title: z.string().trim().min(3).max(300),
    organiser: z.string().trim().min(2).max(200),
    mode: z.enum(['ONLINE', 'OFFLINE', 'HYBRID']),
    startDate: trainingDate,
    endDate: trainingDate,
    duration: z.number().positive(),
    durationUnit: z.enum(['HOURS', 'DAYS']),
    certificateNumber: optionalText(100),
  })
  .superRefine((value, ctx) => {
    const start = campusDay(value.startDate).getTime();
    const end = campusDay(value.endDate).getTime();
    const fail = (path: string, message: string) =>
      ctx.addIssue({ code: 'custom', path: [path], message });
    if (end < start)
      return fail('endDate', 'End date must be on or after the start date.');
    if (end > campusDay().getTime())
      return fail('endDate', 'End date cannot be in the future.');
    const days = (end - start) / DAY_MS + 1;
    const longest = value.durationUnit === 'DAYS' ? days : days * HOURS_PER_DAY;
    if (value.duration > longest)
      fail('duration', 'Length cannot be more than the dates given.');
  });

export type QualificationInput = z.infer<typeof qualificationSchema>;
export type PublicationInput = z.infer<typeof publicationSchema>;
export type TrainingInput = z.infer<typeof trainingSchema>;
