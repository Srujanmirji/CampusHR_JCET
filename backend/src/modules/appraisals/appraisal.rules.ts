import { HttpError } from '../../common/http-error.js';
import type { Access } from '../auth/auth.service.js';

/**
 * Maximum marks, adding up to 100. Second-hand figures: JCET must confirm them
 * before any appraisal is finalised. Copied to each appraisal at submit, so a
 * correction here never changes one that was already submitted.
 */
export const MAX_MARKS = {
  teaching: 25,
  feedback: 25,
  department: 20,
  institute: 10,
  confidential: 10,
  society: 10,
};
export type Scoring = typeof MAX_MARKS;
export const FEEDBACK_OUT_OF = 5;

/** The headings a reviewer types. The feedback mark is calculated. */
export type TypedMarks = Record<
  'teaching' | 'department' | 'institute' | 'society',
  number
>;

export interface Course {
  subject: string;
  classesPlanned: number | null;
  classesHeld: number | null;
  /** Average student feedback, out of 5. */
  feedback: number | null;
}
export interface SelfReport {
  courses: Course[];
  department: string;
  institute: string;
  society: string;
}
export const EMPTY_SELF_REPORT: SelfReport = {
  courses: [],
  department: '',
  institute: '',
  society: '',
};

export type AppraisalStatus =
  'DRAFT' | 'PENDING_HOD' | 'PENDING_PRINCIPAL' | 'FINAL';

const round = (value: number) => Math.round(value * 100) / 100;

/** The plain average of the courses that have feedback, scaled to `max`. */
export function feedbackMark(courses: Course[], max: number) {
  const scores = courses.flatMap((course) => course.feedback ?? []);
  if (scores.length === 0) return 0;
  const average = scores.reduce((sum, score) => sum + score, 0) / scores.length;
  return round((average / FEEDBACK_OUT_OF) * max);
}

export function assertWithin(field: string, value: number, max: number) {
  if (value > max)
    throw new HttpError(
      400,
      'VALIDATION_ERROR',
      `${field}: Enter ${max} or less.`,
    );
}

/** The open part of a review, as stored. The confidential part is separate. */
export function reviewResult(
  typed: TypedMarks,
  courses: Course[],
  scoring: Scoring,
  note: string | null,
) {
  for (const [heading, value] of Object.entries(typed))
    assertWithin(heading, value, scoring[heading as keyof TypedMarks]);
  const marks = { ...typed, feedback: feedbackMark(courses, scoring.feedback) };
  const sum = (values: object) =>
    round(Object.values(values).reduce((total, value) => total + value, 0));
  return {
    marks,
    total: sum(marks),
    outOf: sum(scoring) - scoring.confidential,
    note,
  };
}
export type ReviewResult = ReturnType<typeof reviewResult>;

export const totalWithConfidential = (review: ReviewResult, score: number) =>
  round(review.total + score);

interface Reviewed {
  employeeId: string;
  /** The employee's department today. */
  departmentId: number;
  status: AppraisalStatus;
  hodReviewedById: string | null;
}

/** Whether `appraisal.review` reaches this person's appraisal at all. */
export const isReviewerOf = (
  access: Access,
  row: Pick<Reviewed, 'employeeId' | 'departmentId'>,
) =>
  access.employeeId !== row.employeeId &&
  (access.scope === 'all' ||
    (access.scope === 'department' &&
      access.departmentId === row.departmentId));

/**
 * Who may read the confidential report: the Principal, and an HOD only while it
 * waits for the HOD or when they wrote the HOD review themselves.
 */
export const canOpenReview = (access: Access, row: Reviewed) =>
  isReviewerOf(access, row) &&
  (access.scope === 'all' ||
    row.status === 'PENDING_HOD' ||
    row.hodReviewedById === access.userId);
