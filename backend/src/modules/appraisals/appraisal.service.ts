import { campusDay } from '../../common/campus-time.js';
import { HttpError } from '../../common/http-error.js';
import { parse } from '../../common/validate.js';
import { Prisma } from '../../generated/prisma/client.js';
import type { Access } from '../auth/auth.service.js';
import { employeeScope } from '../employees/employee.service.js';
import type { Notifier } from '../notifications/notifications.service.js';
import type {
  AppraisalRepository,
  AppraisalRow,
  Facts,
  OpenAppraisal,
} from './appraisal.repository.js';
import {
  assertWithin,
  canOpenReview,
  EMPTY_SELF_REPORT,
  feedbackMark,
  isReviewerOf,
  MAX_MARKS,
  reviewResult,
  totalWithConfidential,
  type ReviewResult,
  type Scoring,
  type SelfReport,
} from './appraisal.rules.js';
import {
  submittableReportSchema,
  type ListQuery,
  type ReviewInput,
  type SaveInput,
} from './appraisal.schema.js';

const LINK = '/appraisals';
const REVIEW_LINK = '/appraisals?tab=team';

const notFound = () =>
  new HttpError(404, 'NOT_FOUND', 'No such appraisal, or it is not submitted.');
const forbidden = (message: string) => new HttpError(403, 'FORBIDDEN', message);
const conflict = (code: string, message: string) =>
  new HttpError(409, code, message);
const changed = () =>
  conflict(
    'APPRAISAL_CHANGED',
    'This appraisal was changed since you opened it. Load the latest version.',
  );

const nameOf = ({ employee }: AppraisalRow) =>
  `${employee.firstName} ${employee.lastName}`;
const reportOf = (row: OpenAppraisal) =>
  row.selfReport as unknown as SelfReport;
const scoringOf = (row: OpenAppraisal) =>
  (row.scoring as unknown as Scoring | null) ?? MAX_MARKS;
const reachable = (row: AppraisalRow) => ({
  ...row,
  departmentId: row.employee.departmentId,
});

/** After submission the year is the copy, so renaming it changes nothing. */
function yearOf(row: AppraisalRow) {
  const copy = (row.facts as unknown as Facts | null)?.year;
  const { id, name, startDate, endDate } = row.academicYear;
  return {
    id,
    name,
    startDate: startDate.toISOString().slice(0, 10),
    endDate: endDate.toISOString().slice(0, 10),
    ...copy,
  };
}

const toRow = (row: AppraisalRow, access: Access) => ({
  id: row.id,
  status: row.status,
  year: yearOf(row),
  employee: {
    id: row.employee.id,
    employeeCode: row.employee.employeeCode,
    name: nameOf(row),
    department: row.employee.department,
    designation: row.employee.designation.name,
  },
  submittedAt: row.submittedAt,
  finalisedAt: row.finalisedAt,
  updatedAt: row.updatedAt,
  reviewedByMe: row.hodReviewedById === access.userId,
});

export function createAppraisalService(
  repo: AppraisalRepository,
  notifier: Notifier,
) {
  const toDetail = async (row: OpenAppraisal, access: Access) => ({
    ...toRow(row, access),
    selfReport: reportOf(row),
    facts: row.facts ?? (await repo.facts(row.employeeId, row.academicYear)),
    scoring: scoringOf(row),
    returnNote: row.returnNote,
    // Final marks for the open headings only. Reviewers use `openReview`.
    finalReview: row.status === 'FINAL' ? row.finalReview : null,
  });

  /** The caller's own appraisal. */
  async function own(access: Access, id: string) {
    const row = await repo.find(id);
    if (!row || !access.employeeId || row.employeeId !== access.employeeId)
      throw notFound();
    return row;
  }
  async function ownDraft(access: Access, id: string) {
    const row = await own(access, id);
    if (row.status !== 'DRAFT')
      throw conflict(
        'NOT_A_DRAFT',
        'This appraisal has been submitted and cannot be changed.',
      );
    return row;
  }

  return {
    async list(access: Access, query: ListQuery) {
      const mine = { id: access.employeeId ?? undefined };
      const scope =
        query.view === 'mine'
          ? access.employeeId && mine
          : employeeScope(access);
      const page = { page: query.page, pageSize: query.pageSize };
      if (!scope)
        return { data: [], meta: { ...page, total: 0, notStarted: null } };
      const people: Prisma.EmployeeWhereInput =
        query.view === 'team' && access.employeeId
          ? { AND: [scope, { NOT: mine }] }
          : scope;
      const year =
        query.academicYearId && query.view !== 'mine'
          ? await repo.findYear(query.academicYearId)
          : null;
      const [{ rows, total }, notStarted] = await Promise.all([
        repo.list(
          {
            employee: people,
            academicYearId: query.academicYearId,
            status: query.status,
          },
          {
            skip: (query.page - 1) * query.pageSize,
            take: query.pageSize,
          },
        ),
        year ? repo.notStarted(people, year) : null,
      ]);
      return {
        data: rows.map((row) => toRow(row, access)),
        meta: { ...page, total, notStarted },
      };
    },

    /** Others see an appraisal only once it is submitted. */
    async get(access: Access, id: string) {
      const row = await repo.find(id);
      const isOwn = row && row.employeeId === access.employeeId;
      const inScope =
        row &&
        row.status !== 'DRAFT' &&
        (access.scope === 'all' ||
          (access.scope === 'department' &&
            row.employee.departmentId === access.departmentId));
      if (!isOwn && !inScope) throw notFound();
      return toDetail(row, access);
    },

    async start(access: Access, academicYearId: string, ip?: string) {
      const employee =
        access.employeeId && (await repo.findEmployee(access.employeeId));
      if (!employee || employee.designation.category !== 'TEACHING')
        throw forbidden('Appraisals are for teaching posts only.');
      const year = await repo.findYear(academicYearId);
      if (!year)
        throw new HttpError(404, 'NOT_FOUND', 'Academic year not found.');
      if (year.startDate > campusDay())
        throw conflict('YEAR_NOT_STARTED', 'This year has not started yet.');
      if (employee.joiningDate > year.endDate)
        throw conflict('JOINED_LATER', 'You joined after this year ended.');
      const row = await repo.create(
        {
          employeeId: access.employeeId!,
          academicYearId,
          selfReport: EMPTY_SELF_REPORT,
        },
        { actorUserId: access.userId, action: 'appraisal.start', ip },
      );
      if (!row)
        throw conflict(
          'ALREADY_STARTED',
          'You already have an appraisal for this year.',
        );
      return toDetail(row, access);
    },

    async save(access: Access, id: string, input: SaveInput) {
      await ownDraft(access, id);
      if (!(await repo.saveDraft(id, input.updatedAt, input.selfReport)))
        throw changed();
      return toDetail(await own(access, id), access);
    },

    async remove(access: Access, id: string, ip?: string) {
      await own(access, id);
      const audit = {
        actorUserId: access.userId,
        action: 'appraisal.delete',
        ip,
      };
      if (!(await repo.remove(id, audit)))
        throw conflict(
          'ALREADY_SUBMITTED',
          'Only a draft that was never submitted can be deleted.',
        );
    },

    async submit(access: Access, id: string, updatedAt: Date, ip?: string) {
      const row = await ownDraft(access, id);
      // Check for a newer version first: its report is not what they see.
      if (row.updatedAt.getTime() !== updatedAt.getTime()) throw changed();
      parse(submittableReportSchema, row.selfReport);
      const { departmentId } = row.employee;
      const toHod =
        access.role !== 'HOD' &&
        (await repo.hasHodReviewer(departmentId, row.employeeId));
      const moved = await repo.move(
        { id, status: 'DRAFT', updatedAt },
        {
          status: toHod ? 'PENDING_HOD' : 'PENDING_PRINCIPAL',
          facts: await repo.facts(row.employeeId, row.academicYear),
          scoring: MAX_MARKS,
          submittedAt: new Date(),
          returnNote: null,
        },
        { actorUserId: access.userId, action: 'appraisal.submit', ip },
      );
      if (!moved) throw changed();
      await notifier.notifyRole(
        toHod ? 'HOD' : 'Principal',
        toHod ? departmentId : null,
        {
          kind: 'appraisal.waiting',
          title: 'Appraisal to review',
          body: `${nameOf(moved)} submitted the ${yearOf(moved).name} appraisal.`,
          link: REVIEW_LINK,
        },
        row.employeeId,
      );
      return toDetail(moved, access);
    },

    /** The only place that returns the confidential report or the total of 100. */
    async openReview(access: Access, id: string) {
      const open = await repo.find(id);
      if (!open) throw notFound();
      if (!canOpenReview(access, reachable(open)))
        throw forbidden('You cannot open this review.');
      if (open.status === 'DRAFT') throw notFound();
      const row = await repo.findForReview(id);
      // Checked again: it may have moved between the two reads.
      if (!row || !canOpenReview(access, reachable(row)))
        throw forbidden('You cannot open this review.');
      const part = (
        review: Prisma.JsonValue,
        score: number | null,
        confidentialNote: string | null,
      ) =>
        review === null || score === null
          ? null
          : {
              ...(review as unknown as ReviewResult),
              confidentialScore: score,
              confidentialNote,
              totalOutOf100: totalWithConfidential(
                review as unknown as ReviewResult,
                score,
              ),
            };
      const scoring = scoringOf(row);
      return {
        ...(await toDetail(row, access)),
        feedbackMark: feedbackMark(reportOf(row).courses, scoring.feedback),
        hodReview: part(
          row.hodReview,
          row.hodConfidentialScore,
          row.hodConfidentialNote,
        ),
        finalReview: part(
          row.finalReview,
          row.finalConfidentialScore,
          row.finalConfidentialNote,
        ),
      };
    },

    async review(access: Access, id: string, input: ReviewInput, ip?: string) {
      const row = await repo.find(id);
      if (!row) throw notFound();
      if (!isReviewerOf(access, reachable(row)))
        throw forbidden('You cannot review this appraisal.');
      const isPrincipal = access.scope === 'all';
      if (
        row.status !== 'PENDING_HOD' &&
        !(isPrincipal && row.status === 'PENDING_PRINCIPAL')
      )
        throw conflict(
          'NOT_WAITING',
          'This appraisal is not waiting for your review.',
        );
      if (isPrincipal && row.status === 'PENDING_HOD' && !input.withoutHod)
        throw conflict(
          'HOD_NOT_REVIEWED',
          'The HOD has not reviewed this yet. Confirm to go ahead without it.',
        );

      const from = { id, status: row.status, updatedAt: input.updatedAt };
      const audit = (action: string) => ({
        actorUserId: access.userId,
        action,
        ip,
      });
      const { name } = yearOf(row);

      if (input.action === 'RETURN') {
        const moved = await repo.move(
          from,
          {
            status: 'DRAFT',
            returnNote: input.note,
            facts: Prisma.DbNull,
            scoring: Prisma.DbNull,
            hodReview: Prisma.DbNull,
            hodReviewedById: null,
            hodReviewedAt: null,
            hodConfidentialScore: null,
            hodConfidentialNote: null,
            finalReview: Prisma.DbNull,
            finalConfidentialScore: null,
            finalConfidentialNote: null,
          },
          audit('appraisal.return'),
        );
        if (!moved) throw changed();
        await notifier.notifyEmployee(row.employeeId, {
          kind: 'appraisal.returned',
          title: 'Appraisal sent back',
          body: `Your ${name} appraisal needs changes. Open it to see the note.`,
          link: LINK,
        });
        return { id, status: moved.status, updatedAt: moved.updatedAt };
      }

      const scoring = scoringOf(row);
      const result = reviewResult(
        input.marks,
        reportOf(row).courses,
        scoring,
        input.note,
      );
      const { confidentialScore, confidentialNote } = input;
      assertWithin(
        'confidentialScore',
        confidentialScore,
        scoring.confidential,
      );
      const moved = await repo.move(
        from,
        isPrincipal
          ? {
              status: 'FINAL',
              finalReview: result,
              finalisedById: access.userId,
              finalisedAt: new Date(),
              finalConfidentialScore: confidentialScore,
              finalConfidentialNote: confidentialNote,
            }
          : {
              status: 'PENDING_PRINCIPAL',
              hodReview: result,
              hodReviewedById: access.userId,
              hodReviewedAt: new Date(),
              hodConfidentialScore: confidentialScore,
              hodConfidentialNote: confidentialNote,
            },
        audit(isPrincipal ? 'appraisal.finalise' : 'appraisal.review'),
      );
      if (!moved) throw changed();
      if (isPrincipal)
        await notifier.notifyEmployee(row.employeeId, {
          kind: 'appraisal.final',
          title: 'Appraisal complete',
          body: `Your ${name} appraisal is complete. Open it to see the result.`,
          link: LINK,
        });
      else
        await notifier.notifyRole('Principal', null, {
          kind: 'appraisal.waiting',
          title: 'Appraisal to finalise',
          body: `The HOD has reviewed ${nameOf(row)}’s ${name} appraisal.`,
          link: REVIEW_LINK,
        });
      return { id, status: moved.status, updatedAt: moved.updatedAt };
    },
  };
}

export type AppraisalService = ReturnType<typeof createAppraisalService>;
