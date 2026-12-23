import { z } from 'zod';
import { optionalText } from '../employees/employee.schema.js';

/** The no-dues sections. ACCOUNTS is a tick only: no amounts are kept. */
export const EXIT_SECTIONS = [
  'DEPARTMENT',
  'LIBRARY',
  'LABORATORY',
  'IT',
  'ACCOUNTS',
  'HR_OFFICE',
] as const;
export type ExitSection = (typeof EXIT_SECTIONS)[number];

export const EXIT_TYPES = [
  'RESIGNATION',
  'RETIREMENT',
  'CONTRACT_END',
  'TERMINATION',
  'DEATH',
] as const;

const NOTE_MAX = 500;
const requiredText = (message: string, max: number) =>
  z.string().trim().min(1, message).max(max);
const noticeMonths = z.number().int().min(0).max(24).nullable();
const requiredNote = requiredText('Give a reason.', NOTE_MAX);

export const exitListSchema = z.object({
  view: z.enum(['open', 'closed']).default('open'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});

export const exitResignSchema = z
  .object({
    lastWorkingDay: z.iso.date(),
    reason: requiredText('Enter the reason.', 2000),
  })
  .strict();

export const exitRecordSchema = exitResignSchema
  .extend({
    employeeId: z.uuid(),
    type: z.enum(EXIT_TYPES),
    noticeDate: z.iso.date(),
    // Left out: the months in their appointment letter.
    noticePeriodMonths: noticeMonths.optional(),
  })
  .strict();

// `updatedAt` is the version the person was looking at.
export const exitUpdateSchema = z
  .object({
    updatedAt: z.iso.datetime(),
    noticeDate: z.iso.date().optional(),
    lastWorkingDay: z.iso.date().optional(),
    noticePeriodMonths: noticeMonths.optional(),
  })
  .strict();

export const exitDecisionSchema = z.discriminatedUnion('decision', [
  z
    .object({
      decision: z.literal('APPROVED'),
      updatedAt: z.iso.datetime(),
      note: optionalText(NOTE_MAX),
    })
    .strict(),
  z
    .object({
      decision: z.literal('REJECTED'),
      updatedAt: z.iso.datetime(),
      note: requiredNote,
    })
    .strict(),
]);

export const exitCancelSchema = z.object({ note: requiredNote }).strict();

export const exitSectionSchema = z.enum(EXIT_SECTIONS);

export const exitClearanceSchema = z.discriminatedUnion('cleared', [
  z
    .object({
      cleared: z.literal(true),
      clearedByName: requiredText('Enter who confirmed it.', 120),
      note: optionalText(NOTE_MAX),
    })
    .strict(),
  z
    .object({ cleared: z.literal(false), note: optionalText(NOTE_MAX) })
    .strict(),
]);

export type ExitListQuery = z.infer<typeof exitListSchema>;
export type ExitResignInput = z.infer<typeof exitResignSchema>;
export type ExitRecordInput = z.infer<typeof exitRecordSchema>;
export type ExitUpdateInput = z.infer<typeof exitUpdateSchema>;
export type ExitDecisionInput = z.infer<typeof exitDecisionSchema>;
export type ExitClearanceInput = z.infer<typeof exitClearanceSchema>;
