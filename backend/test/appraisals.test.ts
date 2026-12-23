import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  canOpenReview,
  EMPTY_SELF_REPORT,
  feedbackMark,
  MAX_MARKS,
  reviewResult,
} from '../src/modules/appraisals/appraisal.rules.js';
import {
  reviewSchema,
  selfReportSchema,
  submittableReportSchema,
} from '../src/modules/appraisals/appraisal.schema.js';

const course = (feedback: number | null) => ({
  subject: 'Database Systems',
  classesPlanned: 40,
  classesHeld: 38,
  feedback,
});
const typed = { teaching: 20, department: 15.5, institute: 8, society: 6 };

describe('appraisal marks', () => {
  test('the maximums add up to 100', () => {
    const total = Object.values(MAX_MARKS).reduce((sum, max) => sum + max, 0);
    assert.equal(total, 100);
  });

  test('the feedback mark is the average out of 5, scaled to the maximum', () => {
    assert.equal(feedbackMark([course(4), course(5)], 25), 22.5);
    assert.equal(feedbackMark([course(4), course(null)], 25), 20);
    assert.equal(feedbackMark([course(4.33)], 25), 21.65);
    assert.equal(feedbackMark([course(0)], 25), 0);
    assert.equal(feedbackMark([], 25), 0);
  });

  test('a review holds the open marks and their total only', () => {
    assert.deepEqual(reviewResult(typed, [course(4)], MAX_MARKS, 'Good'), {
      marks: { ...typed, feedback: 20 },
      total: 69.5,
      outOf: 90,
      note: 'Good',
    });
  });

  test('marks follow the maximums passed in, not the current ones', () => {
    const older = { ...MAX_MARKS, teaching: 20, feedback: 10 };
    assert.equal(reviewResult(typed, [course(5)], older, null).outOf, 70);
    assert.throws(
      () =>
        reviewResult({ ...typed, teaching: 20.5 }, [course(5)], older, null),
      { status: 400 },
    );
  });
});

describe('who may open the confidential review', () => {
  const hod = {
    scope: 'department' as const,
    userId: 'hod-login',
    employeeId: 'hod',
    departmentId: 1,
  };
  const row = {
    employeeId: 'teacher',
    departmentId: 1,
    status: 'PENDING_HOD' as const,
    hodReviewedById: null as string | null,
  };
  const done = { ...row, status: 'FINAL' as const };

  test('an HOD: while it waits for them, or when they reviewed it', () => {
    assert.equal(canOpenReview(hod, row), true);
    assert.equal(
      canOpenReview(hod, { ...done, hodReviewedById: 'hod-login' }),
      true,
    );
    assert.equal(canOpenReview(hod, { ...done, hodReviewedById: 'x' }), false);
    assert.equal(canOpenReview(hod, done), false);
    assert.equal(canOpenReview(hod, { ...row, departmentId: 2 }), false);
    assert.equal(canOpenReview({ ...hod, departmentId: null }, row), false);
  });

  test('nobody opens their own, and an own-scope login opens none', () => {
    const principal = { ...hod, scope: 'all' as const, departmentId: null };
    assert.equal(canOpenReview(principal, done), true);
    assert.equal(
      canOpenReview({ ...principal, employeeId: 'teacher' }, done),
      false,
    );
    assert.equal(canOpenReview({ ...hod, employeeId: 'teacher' }, row), false);
    assert.equal(canOpenReview({ ...hod, scope: 'own' }, row), false);
  });
});

describe('appraisal input', () => {
  const report = { ...EMPTY_SELF_REPORT, courses: [course(4)] };
  const ok = (value: unknown) =>
    submittableReportSchema.safeParse(value).success;

  test('a draft may be unfinished; a submitted report may not', () => {
    const blank = {
      subject: '',
      classesPlanned: null,
      classesHeld: null,
      feedback: null,
    };
    const draft = { ...report, courses: [blank] };
    assert.ok(selfReportSchema.safeParse(draft).success);
    assert.equal(ok(draft), false);
    assert.equal(ok(EMPTY_SELF_REPORT), false);
    assert.equal(ok({ ...report, courses: [course(null)] }), false);
    assert.ok(ok(report));
    assert.ok(ok({ ...report, courses: [course(4), course(null)] }));
  });

  test('impossible values and unknown fields are refused', () => {
    for (const change of [
      { feedback: 5.1 },
      { feedback: -1 },
      { classesHeld: 2.5 },
      { classesPlanned: -3 },
      { salary: 1 },
    ])
      assert.equal(
        selfReportSchema.safeParse({
          ...report,
          courses: [{ ...course(4), ...change }],
        }).success,
        false,
      );
  });

  test('marks go up in halves, and a return needs a note', () => {
    const complete = {
      action: 'COMPLETE',
      updatedAt: new Date().toISOString(),
      marks: typed,
      confidentialScore: 7.5,
    };
    const valid = (value: unknown) => reviewSchema.safeParse(value).success;
    assert.ok(valid(complete));
    assert.equal(
      valid({ ...complete, marks: { ...typed, society: 6.25 } }),
      false,
    );
    assert.equal(valid({ ...complete, confidentialScore: -0.5 }), false);
    assert.equal(
      valid({ ...complete, marks: { ...typed, feedback: 25 } }),
      false,
    );
    const back = { action: 'RETURN', updatedAt: complete.updatedAt };
    assert.equal(valid(back), false);
    assert.equal(valid({ ...back, note: '  ' }), false);
    assert.ok(valid({ ...back, note: 'Add your lab classes.' }));
  });
});
