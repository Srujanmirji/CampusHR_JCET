import { z } from 'zod';
import { ApiError, apiRequest } from '@/services/api';

export const STATUS_LABELS = {
  DRAFT: 'Not submitted',
  PENDING_HOD: 'Waiting for HOD',
  PENDING_PRINCIPAL: 'Waiting for Principal',
  FINAL: 'Complete',
} as const;
export type AppraisalStatus = keyof typeof STATUS_LABELS;

/** The headings a reviewer types; student feedback is calculated. */
export const TYPED_HEADINGS = {
  teaching: 'Teaching',
  department: 'Department work',
  institute: 'College work',
  society: 'Work for society',
} as const;
export type TypedHeading = keyof typeof TYPED_HEADINGS;

const status = z.enum(['DRAFT', 'PENDING_HOD', 'PENDING_PRINCIPAL', 'FINAL']);
const rowSchema = z.object({
  id: z.string(),
  status,
  year: z.object({
    id: z.string(),
    name: z.string(),
    startDate: z.string(),
    endDate: z.string(),
  }),
  employee: z.object({
    id: z.string(),
    employeeCode: z.string(),
    name: z.string(),
    department: z.object({ code: z.string(), name: z.string() }),
    designation: z.string(),
  }),
  submittedAt: z.string().nullable(),
  finalisedAt: z.string().nullable(),
  updatedAt: z.string(),
  reviewedByMe: z.boolean(),
});
export type AppraisalRow = z.infer<typeof rowSchema>;

const reportSchema = z.object({
  courses: z.array(
    z.object({
      subject: z.string(),
      classesPlanned: z.number().nullable(),
      classesHeld: z.number().nullable(),
      feedback: z.number().nullable(),
    }),
  ),
  department: z.string(),
  institute: z.string(),
  society: z.string(),
});
export type SelfReport = z.infer<typeof reportSchema>;

const factsSchema = z.object({
  upTo: z.string(),
  weeklyHours: z.object({
    theoryHours: z.number(),
    labHours: z.number(),
    totalHours: z.number(),
  }),
  attendance: z.record(z.string(), z.number()),
  publications: z.array(
    z.object({ title: z.string(), venue: z.string(), year: z.number() }),
  ),
  completedWork: z.array(z.string()),
  examDuties: z.number(),
  trainings: z.array(
    z.object({
      title: z.string(),
      organiser: z.string(),
      duration: z.number(),
      durationUnit: z.enum(['HOURS', 'DAYS']),
    }),
  ),
});
export type Facts = z.infer<typeof factsSchema>;

const marksSchema = z.object({
  teaching: z.number(),
  feedback: z.number(),
  department: z.number(),
  institute: z.number(),
  society: z.number(),
});
const resultSchema = z.object({
  marks: marksSchema,
  total: z.number(),
  outOf: z.number(),
  note: z.string().nullable(),
});
export type ReviewResult = z.infer<typeof resultSchema>;
const confidentialResultSchema = resultSchema.extend({
  confidentialScore: z.number(),
  confidentialNote: z.string().nullable(),
  totalOutOf100: z.number(),
});
export type ConfidentialResult = z.infer<typeof confidentialResultSchema>;

const scoringSchema = marksSchema.extend({ confidential: z.number() });
export type Scoring = z.infer<typeof scoringSchema>;

const detailSchema = rowSchema.extend({
  selfReport: reportSchema,
  facts: factsSchema,
  scoring: scoringSchema,
  returnNote: z.string().nullable(),
  finalReview: resultSchema.nullable(),
});
export type Appraisal = z.infer<typeof detailSchema>;
const reviewSchema = detailSchema.extend({
  feedbackMark: z.number(),
  hodReview: confidentialResultSchema.nullable(),
  finalReview: confidentialResultSchema.nullable(),
});
export type AppraisalReview = z.infer<typeof reviewSchema>;

const listSchema = z.object({
  data: z.array(rowSchema),
  meta: z.object({
    page: z.number(),
    pageSize: z.number(),
    total: z.number(),
    notStarted: z.number().nullable(),
  }),
});

export interface AppraisalFilters {
  view: 'mine' | 'team';
  academicYearId?: string;
  status?: AppraisalStatus;
  page?: number;
  pageSize?: number;
}
export type ReviewInput = { updatedAt: string; withoutHod: boolean } & (
  | { action: 'RETURN'; note: string }
  | {
      action: 'COMPLETE';
      marks: Record<TypedHeading, number>;
      note: string;
      confidentialScore: number;
      confidentialNote: string;
    }
);

const path = (id: string, action = '') =>
  `/appraisals/${encodeURIComponent(id)}${action}`;
const detail = async (response: Promise<unknown>) =>
  z.object({ data: detailSchema }).parse(await response).data;

export async function listAppraisals(filters: AppraisalFilters) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(filters))
    if (value !== undefined) query.set(key, String(value));
  return listSchema.parse(await apiRequest(`/appraisals?${query}`));
}
export const getAppraisal = (id: string) => detail(apiRequest(path(id)));
export const startAppraisal = (academicYearId: string) =>
  detail(
    apiRequest('/appraisals', { method: 'POST', body: { academicYearId } }),
  );
export const saveAppraisal = (
  id: string,
  body: { updatedAt: string; selfReport: SelfReport },
) => detail(apiRequest(path(id), { method: 'PATCH', body }));
export const submitAppraisal = (id: string, updatedAt: string) =>
  detail(
    apiRequest(path(id, '/submit'), { method: 'POST', body: { updatedAt } }),
  );
export const deleteAppraisal = (id: string) =>
  apiRequest(path(id), { method: 'DELETE' });
export async function getReview(id: string) {
  const response = await apiRequest(path(id, '/review'));
  return z.object({ data: reviewSchema }).parse(response).data;
}
export const sendReview = (id: string, body: ReviewInput) =>
  apiRequest(path(id, '/review'), { method: 'POST', body });

const dateFormat = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'Asia/Kolkata',
});
export const formatDate = (value: string) => dateFormat.format(new Date(value));

export const errorMessage = (error: unknown) =>
  error instanceof ApiError
    ? error.message
    : 'Something went wrong. Try again.';
