// Runs only through `npm run test:db` (see test/db/run.ts).
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { startTestApp } from './helpers.js';

// 2033-01-03 is a Monday. No other test uses this year.
const YEAR = '2033';

describe('compensatory off (PostgreSQL)', () => {
  let t: Awaited<ReturnType<typeof startTestApp>>;
  let hr: { id: string; token: string };
  let faculty: { id: string; token: string };
  let policyId: string;
  const types: Record<string, number> = {};

  const policy = (body: Record<string, unknown>) =>
    t.request('POST', '/leave-policies', hr.token, {
      name: `${String(body.code)} test`,
      policyYear: YEAR,
      employeeCategory: 'TEACHING',
      effectiveFrom: `${YEAR}-01-01`,
      ...body,
    });
  const adjust = (body: Record<string, unknown>) =>
    t.request('POST', '/leave-adjustments', hr.token, {
      employeeId: faculty.id,
      leaveCode: 'COMP_OFF',
      policyYear: YEAR,
      adjustmentType: 'CREDIT',
      days: 1,
      reason: 'Worked on 2 January 2033',
      ...body,
    });
  const apply = (date: string, body: Record<string, unknown> = {}) =>
    t.request('POST', '/leave/requests', faculty.token, {
      leaveTypeId: types.COMP_OFF,
      startDate: date,
      endDate: date,
      reason: 'Time off for Sunday duty',
      ...body,
    });
  const balance = async () =>
    (
      await t.request('GET', `/leave/balances?year=${YEAR}`, faculty.token)
    ).data.find(
      (row: { leaveType: { code: string } }) =>
        row.leaveType.code === 'COMP_OFF',
    );

  before(async () => {
    t = await startTestApp();
    hr = await t.person({
      key: 'co-hr',
      role: 'HR Admin',
      code: 'CO-ADM-001',
      department: 'ADMIN',
    });
    faculty = await t.person({
      key: 'co-faculty',
      role: 'Faculty',
      code: 'CO-CSE-001',
      department: 'CSE',
    });
    for (const { code, id } of await t.prisma.leaveType.findMany()) {
      types[code] = id;
    }
  });
  after(async () => {
    const people = { in: [hr.id, faculty.id] };
    await t.prisma.leaveRequest.deleteMany({ where: { employeeId: people } });
    await t.prisma.leaveBalanceAdjustment.deleteMany({
      where: { employeeId: people },
    });
    await t.prisma.leavePolicy.deleteMany({ where: { policyYear: YEAR } });
    await t.prisma.user.deleteMany({ where: { employeeId: people } });
    await t.prisma.employee.deleteMany({ where: { id: people } });
    await t.stop();
  });

  test('without an approved policy nobody can apply or be credited', async () => {
    for (const code of ['COMP_OFF', 'MATERNITY', 'PATERNITY']) {
      const refused = await apply(`${YEAR}-01-03`, {
        leaveTypeId: types[code],
      });
      assert.equal(refused.status, 409, code);
      assert.equal(refused.error!.code, 'POLICY_NOT_APPROVED');
    }
    const credit = await adjust({});
    assert.equal(credit.status, 409);
    assert.equal(credit.error!.code, 'POLICY_NOT_APPROVED');
  });

  test('a new leave type’s policy is active only once approved', async () => {
    for (const code of ['COMP_OFF', 'MATERNITY', 'PATERNITY']) {
      const early = await policy({ code, annualEntitlement: 0 });
      assert.equal(early.status, 400, code);
      assert.match(early.error!.message, /approved/i);
    }
    const draft = await policy({
      code: 'COMP_OFF',
      annualEntitlement: 0,
      halfDayAllowed: true,
      active: false,
    });
    assert.equal(draft.status, 201);
    policyId = draft.data.id;

    const edit = (body: Record<string, unknown>) =>
      t.request('PATCH', `/leave-policies/${policyId}`, hr.token, body);
    assert.equal((await edit({ active: true })).status, 400);
    const approved = await edit({ approvalStatus: 'APPROVED', active: true });
    assert.equal(approved.status, 200);
    // The merged result counts, not only the fields that were sent.
    assert.equal((await edit({ approvalStatus: 'DRAFT' })).status, 400);
    assert.equal((await edit({ name: 'Compensatory Off' })).status, 200);
    for (const annualEntitlement of [1, null]) {
      const refused = await edit({ annualEntitlement });
      assert.equal(refused.status, 400);
      assert.match(refused.error!.message, /0 days/);
    }
  });

  test('a comp-off policy must give 0 days, even as a draft', async () => {
    for (const annualEntitlement of [5, null, undefined]) {
      const refused = await policy({
        code: 'COMP_OFF',
        employeeCategory: 'NON_TEACHING',
        active: false,
        annualEntitlement,
      });
      assert.equal(refused.status, 400);
      assert.match(refused.error!.message, /0 days/);
    }
  });

  test('an active but unapproved policy already in the database is not used', async () => {
    const setStatus = (approvalStatus: 'APPROVED' | 'AWAITING_APPROVAL') =>
      t.prisma.leavePolicy.update({
        where: { id: policyId },
        data: { approvalStatus },
      });
    await setStatus('AWAITING_APPROVAL');
    const applied = await apply(`${YEAR}-01-03`);
    const credited = await adjust({});
    await setStatus('APPROVED');
    assert.equal(applied.error?.code, 'POLICY_NOT_APPROVED');
    assert.equal(credited.error?.code, 'POLICY_NOT_APPROVED');
  });

  test('a date the approved policy does not cover is refused', async () => {
    const setEnd = (effectiveTo: string | null) =>
      t.request('PATCH', `/leave-policies/${policyId}`, hr.token, {
        effectiveTo,
      });
    assert.equal((await setEnd(`${YEAR}-06-30`)).status, 200);
    const late = await apply(`${YEAR}-07-04`);
    assert.equal((await setEnd(null)).status, 200);
    assert.equal(late.status, 409);
    assert.equal(late.error!.code, 'POLICY_NOT_APPROVED');
  });

  test('days come only from credits, in half days', async () => {
    const none = await apply(`${YEAR}-01-03`);
    assert.equal(none.status, 400);
    assert.equal(none.error!.code, 'INSUFFICIENT_BALANCE');

    for (const days of [0.25, 1.2]) {
      const refused = await adjust({ days });
      assert.equal(refused.status, 400);
      assert.match(refused.error!.message, /half/i);
    }
    assert.equal((await adjust({ days: 1 })).status, 201);
    assert.equal((await adjust({ days: 0.5 })).status, 201);
    assert.equal((await balance()).entitled, 1.5);

    const half = await apply(`${YEAR}-01-03`, { halfDay: 'FIRST' });
    assert.equal(half.status, 201);
    assert.equal(half.data.days, 0.5);
    assert.equal((await balance()).remaining, 1);
  });

  test('two requests competing for the last credit save only one', async () => {
    const results = await Promise.all([
      apply(`${YEAR}-01-04`),
      apply(`${YEAR}-01-05`),
    ]);
    assert.deepEqual(
      results.map(({ status }) => status === 201).sort(),
      [false, true],
      JSON.stringify(results),
    );
    const loser = results.find(({ status }) => status !== 201)!;
    assert.ok(
      ['LEAVE_CHANGED', 'INSUFFICIENT_BALANCE'].includes(loser.error!.code),
    );
    assert.equal((await balance()).remaining, 0);

    // HR can still correct a wrong credit after it was used.
    assert.equal(
      (await adjust({ adjustmentType: 'DEBIT', days: 1 })).status,
      201,
    );
    assert.equal((await balance()).remaining, -1);
  });

  test('nobody adjusts their own balance; other adjustments are audited', async () => {
    for (const leaveCode of ['COMP_OFF', 'CL']) {
      const own = await adjust({ employeeId: hr.id, leaveCode });
      assert.equal(own.status, 403, leaveCode);
    }
    const saved = await adjust({ leaveCode: 'CL', days: 0.25 });
    assert.equal(saved.status, 201, 'other types keep their rules');
    const audit = await t.prisma.auditLog.findFirstOrThrow({
      where: { resource: 'leave_adjustment', resourceId: saved.data.id },
    });
    const actor = await t.prisma.user.findFirstOrThrow({
      where: { employeeId: hr.id },
    });
    assert.equal(audit.action, 'leave_adjustment.create');
    assert.equal(audit.actorUserId, actor.id);
    const after = audit.afterJson as Record<string, unknown>;
    assert.deepEqual(
      [after.employeeId, after.leaveCode, after.adjustmentType, after.days],
      [faculty.id, 'CL', 'CREDIT', 0.25],
    );
  });

  test('Casual Leave still works while its policy awaits approval', async () => {
    const casual = await policy({ code: 'CL', annualEntitlement: 12 });
    assert.equal(casual.status, 201);
    assert.equal(casual.data.approvalStatus, 'AWAITING_APPROVAL');
    const applied = await apply(`${YEAR}-01-10`, { leaveTypeId: types.CL });
    assert.equal(applied.status, 201);
  });

  test('Casual Leave with no policy still uses its yearly quota', async () => {
    await t.prisma.leavePolicy.deleteMany({
      where: { policyYear: YEAR, code: 'CL' },
    });
    const applied = await apply(`${YEAR}-01-11`, { leaveTypeId: types.CL });
    assert.equal(applied.status, 201);
    assert.equal(applied.data.policyId, null);
  });
});
