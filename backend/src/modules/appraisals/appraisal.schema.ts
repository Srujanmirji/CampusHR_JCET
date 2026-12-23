import { z } from 'zod';
import { FEEDBACK_OUT_OF } from './appraisal.rules.js';

const MAX_COURSES = 30;
const LONG_TEXT = 5000;
const NOTE = 2000;

const classes = z.number().int().min(0).max(1000);
const courseSchema = z.strictObject({
  subject: z.string().trim().max(200),
  classesPlanned: classes.nullable(),
  classesHeld: classes.nullable(),
  feedback: z.number().min(0).max(FEEDBACK_OUT_OF).nullable(),
});
const activities = z.string().trim().max(LONG_TEXT);

/** What a draft may hold: it can be unfinished, but never impossible. */
export const selfReportSchema = z.strictObject({
  courses: z.array(courseSchema).max(MAX_COURSES),
  department: activities,
  institute: activities,
  society: activities,
});

/** What the report must hold before it is submitted. */
export const submittableReportSchema = selfReportSchema.superRefine(
  ({ courses }, ctx) => {
    const fail = (message: string) =>
      ctx.addIssue({ code: 'custom', path: ['courses'], message });
    if (courses.length === 0)
      return fail('Add at least one subject you taught.');
    if (
      courses.some(
        (course) =>
          !course.subject ||
          course.classesPlanned === null ||
          course.classesHeld === null,
      )
    )
      return fail('Enter the name and both class counts for every subject.');
    if (courses.every((course) => course.feedback === null))
      fail('Enter the student feedback for at least one subject.');
  },
);

const updatedAt = z.iso.datetime().transform((value) => new Date(value));

export const listSchema = z.object({
  view: z.enum(['mine', 'team']).optional(),
  academicYearId: z.uuid().optional(),
  status: z
    .enum(['DRAFT', 'PENDING_HOD', 'PENDING_PRINCIPAL', 'FINAL'])
    .optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});
export const startSchema = z.strictObject({ academicYearId: z.uuid() });
export const saveSchema = z.strictObject({
  updatedAt,
  selfReport: selfReportSchema,
});
export const submitSchema = z.strictObject({ updatedAt });

const mark = z.number().min(0).multipleOf(0.5);
const note = z
  .string()
  .trim()
  .max(NOTE)
  .nullish()
  .transform((value) => value || null);
// The Principal has confirmed that the HOD has not reviewed this.
const withoutHod = z.boolean().default(false);

export const reviewSchema = z.discriminatedUnion('action', [
  z.strictObject({
    action: z.literal('COMPLETE'),
    updatedAt,
    withoutHod,
    marks: z.strictObject({
      teaching: mark,
      department: mark,
      institute: mark,
      society: mark,
    }),
    note,
    confidentialScore: mark,
    confidentialNote: note,
  }),
  z.strictObject({
    action: z.literal('RETURN'),
    updatedAt,
    withoutHod,
    note: z.string().trim().min(3).max(NOTE),
  }),
]);

export type ListQuery = z.infer<typeof listSchema>;
export type SaveInput = z.infer<typeof saveSchema>;
export type ReviewInput = z.infer<typeof reviewSchema>;
