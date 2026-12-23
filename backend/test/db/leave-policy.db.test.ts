import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import type { Prisma } from '../../src/generated/prisma/client.js';
import { createPrismaClient } from '../../src/database/prisma.js';
import { seedReferenceData } from '../../src/database/reference-data.js';
import type { Access } from '../../src/modules/auth/auth.service.js';
import { createLeavePolicyRepository } from '../../src/modules/leave/leave-policy.repository.js';
import { createLeavePolicyService } from '../../src/modules/leave/leave-policy.service.js';
import { createLeaveRepository } from '../../src/modules/leave/leave.repository.js';
import type { CreateLeavePolicyInput } from '../../src/modules/leave/leave-policy.schema.js';
import {
  copyPoliciesInto,
  copyPoliciesToYear,
} from '../../src/modules/leave/leave-policy-year.js';
import { startTestApp } from './helpers.js';

const prisma = createPrismaClient(process.env.DATABASE_URL!);
const secondPrisma = createPrismaClient(process.env.DATABASE_URL!);
const first = createLeavePolicyService(
  createLeavePolicyRepository(prisma),
  createLeaveRepository(prisma),
);
const second = createLeavePolicyService(
  createLeavePolicyRepository(secondPrisma),
  createLeaveRepository(secondPrisma),
);
const access: Access = {
  role: 'HR Admin',
  scope: 'all',
  employeeId: null,
  departmentId: null,
  userId: randomUUID(),
};

// A policy needs a leave type with the same code.
const testCodes: string[] = [];

before(() => seedReferenceData(prisma));

after(async () => {
  await prisma.leavePolicy.deleteMany({ where: { code: { in: testCodes } } });
  await prisma.leaveType.deleteMany({ where: { code: { in: testCodes } } });
  await Promise.all([prisma.$disconnect(), secondPrisma.$disconnect()]);
});

async function leaveType() {
  const code = `TX-${randomUUID().slice(0, 12)}`.toUpperCase();
  testCodes.push(code);
  return prisma.leaveType.create({ data: { code, name: code } });
}

async function policy(): Promise<CreateLeavePolicyInput> {
  return {
    code: (await leaveType()).code,
    name: 'Disposable concurrency policy',
    policyYear: '2034',
    employeeCategory: 'TEACHING',
    effectiveFrom: '2034-01-01',
    effectiveTo: '2034-04-30',
  };
}

function assertOneWrite(results: PromiseSettledResult<unknown>[]) {
  assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
  const rejected = results.find((r) => r.status === 'rejected');
  assert.equal(rejected?.reason.status, 409, String(rejected?.reason));
}

test('concurrent institution-wide policy creation permits one overlapping save', async () => {
  const input = await policy();
  const results = await Promise.allSettled([
    first.createPolicy(access, input),
    second.createPolicy(access, input),
  ]);
  assertOneWrite(results);

  const adjacent = await second.createPolicy(access, {
    ...input,
    effectiveFrom: '2034-05-01',
    effectiveTo: '2034-08-31',
  });
  assert.equal(adjacent.version, 2);
  const rows = await prisma.leavePolicy.findMany({
    where: {
      code: input.code.toUpperCase(),
      departmentId: null,
      policyGroupId: null,
    },
    orderBy: { version: 'asc' },
  });
  assert.deepEqual(
    rows.map(({ version }) => version),
    [1, 2],
  );
});

test('policy updates keep version identity unique even when scope fields are null', async () => {
  const input = await policy();
  const original = await first.createPolicy(access, input);
  const adjacent = await second.createPolicy(access, {
    ...input,
    effectiveFrom: '2034-05-01',
    effectiveTo: '2034-08-31',
  });

  const edited = await first.updatePolicy(access, original.id, {
    name: 'Updated policy',
  });
  assert.equal(edited.version, adjacent.version + 1);
});

test('two otherwise valid edits cannot extend active ranges into each other', async () => {
  const input = await policy();
  const early = await first.createPolicy(access, input);
  const late = await second.createPolicy(access, {
    ...input,
    effectiveFrom: '2034-09-01',
    effectiveTo: '2034-12-31',
  });

  assertOneWrite(
    await Promise.allSettled([
      first.updatePolicy(access, early.id, { effectiveTo: '2034-06-30' }),
      second.updatePolicy(access, late.id, { effectiveFrom: '2034-06-01' }),
    ]),
  );
  const [updatedEarly, updatedLate] = await Promise.all([
    prisma.leavePolicy.findUniqueOrThrow({ where: { id: early.id } }),
    prisma.leavePolicy.findUniqueOrThrow({ where: { id: late.id } }),
  ]);
  assert.ok(
    updatedEarly.effectiveTo &&
      updatedEarly.effectiveTo < updatedLate.effectiveFrom,
  );
});

class Rollback extends Error {}

/** Runs against the shared database and always undoes the changes. */
async function rolledBack(
  work: (tx: Prisma.TransactionClient) => Promise<void>,
) {
  await assert.rejects(
    prisma.$transaction(
      async (tx) => {
        await work(tx);
        throw new Rollback();
      },
      { timeout: 30_000 },
    ),
    Rollback,
  );
}

const migrationSql = readFileSync(
  new URL(
    '../../src/database/migrations/20261224090000_leave_policies_2027/migration.sql',
    import.meta.url,
  ),
  'utf8',
);
const day = (value: string) => new Date(`${value}T00:00:00Z`);

for (const [name, copy] of [
  ['migration', (tx) => tx.$executeRawUnsafe(migrationSql)],
  ['cron copy', (tx) => copyPoliciesInto(tx, 2027)],
] as [string, (tx: Prisma.TransactionClient) => Promise<number>][]) {
  test(`${name}: copies one policy per scope from 2026 to 2027`, () =>
    rolledBack(async (tx) => {
      const type = await tx.leaveType.create({
        data: { code: 'COPYTEST', name: 'Copy test' },
      });
      await tx.leavePolicy.deleteMany({ where: { policyYear: '2027' } });
      const group = await tx.employeePolicyGroup.findFirstOrThrow({
        where: { employeeCategory: 'TEACHING' },
      });
      const department = await tx.department.findFirstOrThrow();
      const base = {
        code: 'COPYTEST',
        policyYear: '2026',
        employeeCategory: 'TEACHING' as const,
        effectiveFrom: day('2026-01-01'),
      };
      // No leave type, and every rule away from its default.
      const full = await tx.leavePolicy.create({
        data: {
          ...base,
          name: 'active v1',
          description: 'Described',
          appliesToAllCategories: true,
          employmentType: 'CONTRACT',
          annualEntitlement: 7.5,
          entitlementUnit: 'CALENDAR_DAYS',
          carryForwardAllowed: true,
          carryForwardLimit: 4.5,
          carryForwardExpiryMonths: 3,
          lapseAtYearEnd: false,
          halfDayAllowed: true,
          minimumNoticeDays: 6,
          maximumConsecutiveDays: 9,
          minimumServiceDays: 80,
          attachmentRequired: true,
          attachmentRequiredAfterDays: 2.5,
          reasonRequired: false,
          attendanceStatus: 'ON_DUTY',
          affectsTimetable: false,
          requiresAcademicCoverage: false,
          requiresOperationalCoverage: true,
          reservePendingBalance: false,
          approvalPolicyKey: 'MEDICAL_LEAVE',
          approvalStatus: 'APPROVED',
          calendarPolicyKey: 'OTHER',
        },
      });
      const rows: Partial<Prisma.LeavePolicyUncheckedCreateInput>[] = [
        { name: 'inactive v2', version: 2, active: false },
        // The later half of the year wins in a department.
        {
          name: 'second half',
          departmentId: department.id,
          effectiveFrom: day('2026-07-01'),
        },
        {
          name: 'first half',
          departmentId: department.id,
          version: 5,
          effectiveTo: day('2026-06-30'),
        },
        // Same start date: the higher version wins; 31 December still counts.
        {
          name: 'group v1',
          policyGroupId: group.id,
          effectiveTo: day('2026-12-31'),
        },
        {
          name: 'group v2',
          policyGroupId: group.id,
          version: 2,
          effectiveTo: day('2026-12-31'),
        },
        {
          name: 'ended early',
          employeeCategory: 'NON_TEACHING',
          effectiveTo: day('2026-12-30'),
        },
        {
          name: 'inactive only',
          employeeCategory: 'NON_TEACHING',
          departmentId: department.id,
          active: false,
        },
        {
          name: 'academic year',
          policyYear: '2026-27',
          employeeCategory: 'NON_TEACHING',
          policyGroupId: group.id,
        },
      ];
      for (const row of rows) {
        await tx.leavePolicy.create({
          data: {
            ...base,
            leaveTypeId: type.id,
            ...row,
          } as Prisma.LeavePolicyUncheckedCreateInput,
        });
      }

      const created = await copy(tx);
      const copies = await tx.leavePolicy.findMany({
        where: { policyYear: '2027' },
      });
      assert.equal(copies.length, created);
      const mine = copies.filter((row) => row.code === 'COPYTEST');
      assert.deepEqual(mine.map((row) => row.name).sort(), [
        'active v1',
        'group v2',
        'inactive only',
        'second half',
      ]);
      for (const row of copies) {
        assert.equal(row.version, 1);
        assert.deepEqual(row.effectiveFrom, day('2027-01-01'));
        assert.equal(row.effectiveTo, null);
        assert.ok(row.leaveTypeId, `${row.name} has a leave type`);
      }
      const copied = mine.find((row) => row.name === 'active v1')!;
      assert.notEqual(copied.id, full.id);
      assert.deepEqual(
        { ...copied, id: 0, createdAt: 0, updatedAt: 0 },
        {
          ...full,
          id: 0,
          createdAt: 0,
          updatedAt: 0,
          policyYear: '2027',
          leaveTypeId: type.id,
          effectiveFrom: day('2027-01-01'),
        },
      );
      assert.equal(
        mine.find((row) => row.name === 'inactive only')!.active,
        false,
      );

      assert.equal(await copy(tx), 0);
    }));
}

test('one stray 2027 policy does not stop the migration copying the rest', () =>
  rolledBack(async (tx) => {
    await tx.leavePolicy.deleteMany({ where: { policyYear: '2027' } });
    const source = await tx.leavePolicy.findFirstOrThrow({
      where: { code: 'RH', policyYear: '2026', employeeCategory: 'TEACHING' },
    });
    const stray = await tx.leavePolicy.create({
      data: {
        ...source,
        id: randomUUID(),
        policyYear: '2027',
        name: 'Added by HR',
      },
    });

    assert.ok((await tx.$executeRawUnsafe(migrationSql)) > 0);

    const rows = await tx.leavePolicy.findMany({
      where: { policyYear: '2027', departmentId: null, policyGroupId: null },
    });
    assert.ok(rows.some((r) => r.code === 'CL'));
    assert.deepEqual(
      rows
        .filter((r) => r.code === 'RH' && r.employeeCategory === 'TEACHING')
        .map((r) => r.id),
      [stray.id],
    );
  }));

test('a group policy still decides after the general one is edited', async () => {
  const t = await startTestApp();
  const year = '2046';
  const hr = await t.person({
    key: 'gp-hr',
    role: 'HR Admin',
    code: 'GP-HR',
    department: 'ADMIN',
  });
  const faculty = await t.person({
    key: 'gp-faculty',
    role: 'Faculty',
    code: 'GP-FACULTY',
    department: 'CSE',
  });
  const people = { in: [hr.id, faculty.id] };
  const group = await prisma.employeePolicyGroup.create({
    data: { name: 'GP group', employeeCategory: 'TEACHING' },
  });
  try {
    await prisma.employee.update({
      where: { id: faculty.id },
      data: { policyGroupId: group.id },
    });
    const department = await t.department('CSE');
    const types = await prisma.leaveType.findMany();
    for (const code of ['CL', 'MATERNITY']) {
      const save = async (body: Record<string, unknown>) => {
        const saved = await t.request('POST', '/leave-policies', hr.token, {
          code,
          name: `${code} test`,
          policyYear: year,
          employeeCategory: 'TEACHING',
          effectiveFrom: `${year}-01-01`,
          approvalStatus: 'APPROVED',
          ...body,
        });
        assert.equal(saved.status, 201, JSON.stringify(saved));
        return saved.data.id as string;
      };
      const general = await save({ annualEntitlement: 180 });
      const own = await save({
        annualEntitlement: 9,
        departmentId: department,
      });
      await save({ annualEntitlement: 5, policyGroupId: group.id });
      // Each edit gives the wider policy a higher version.
      for (const id of [general, own, general, own, general]) {
        const edited = await t.request(
          'PATCH',
          `/leave-policies/${id}`,
          hr.token,
          { description: 'Edited' },
        );
        assert.equal(edited.status, 200);
      }
      const applied = await t.request(
        'POST',
        '/leave/requests',
        faculty.token,
        {
          leaveTypeId: types.find((type) => type.code === code)!.id,
          startDate: `${year}-03-05`,
          endDate: `${year}-03-16`,
          reason: 'Test',
        },
      );
      assert.equal(applied.status, 400, JSON.stringify(applied));
      assert.match(applied.error!.message, /5 days/);
      const balances = await t.request(
        'GET',
        `/leave/balances?year=${year}`,
        faculty.token,
      );
      assert.equal(
        balances.data.find(
          (row: { leaveType: { code: string } }) => row.leaveType.code === code,
        ).entitled,
        5,
      );
    }
  } finally {
    await prisma.leaveRequest.deleteMany({ where: { employeeId: people } });
    await prisma.leavePolicy.deleteMany({ where: { policyYear: year } });
    await prisma.user.deleteMany({ where: { employeeId: people } });
    await prisma.employee.deleteMany({ where: { id: people } });
    await prisma.employeePolicyGroup.delete({ where: { id: group.id } });
    await t.stop();
  }
});

test('the daily copy never brings back a policy HR deleted', () =>
  rolledBack(async (tx) => {
    await tx.leavePolicy.deleteMany({ where: { policyYear: '2027' } });
    assert.ok((await copyPoliciesInto(tx, 2027)) > 1);
    const row = await tx.leavePolicy.findFirstOrThrow({
      where: { policyYear: '2027' },
    });
    await tx.leavePolicy.delete({ where: { id: row.id } });
    assert.equal(await copyPoliciesInto(tx, 2027), 0);
  }));

test('seeding again does not recreate a policy HR moved to a group', () =>
  rolledBack(async (tx) => {
    const group = await tx.employeePolicyGroup.findFirstOrThrow({
      where: { employeeCategory: 'TEACHING' },
    });
    await tx.leavePolicy.updateMany({
      where: { code: 'CL', policyYear: '2026', employeeCategory: 'TEACHING' },
      data: { policyGroupId: group.id },
    });
    const count = await tx.leavePolicy.count();
    await seedReferenceData(tx as typeof prisma);
    assert.equal(await tx.leavePolicy.count(), count);
  }));

test('two yearly copies at once make one set of policies and one audit row', async () => {
  const type = await leaveType();
  await prisma.leavePolicy.create({
    data: {
      code: type.code,
      name: 'Yearly',
      policyYear: '2040',
      employeeCategory: 'TEACHING',
      effectiveFrom: day('2040-01-01'),
    },
  });
  const created = await Promise.all([
    copyPoliciesToYear(prisma, 2041),
    copyPoliciesToYear(secondPrisma, 2041),
  ]);
  assert.deepEqual(created.sort(), [0, 1]);
  assert.equal(
    await prisma.leavePolicy.count({ where: { policyYear: '2041' } }),
    1,
  );
  assert.equal(await copyPoliciesToYear(prisma, 2041), 0);
  const audits = await prisma.auditLog.findMany({
    where: { action: 'leave_policy.copy_year', resourceId: '2041' },
  });
  assert.equal(audits.length, 1);
  assert.equal(audits[0]!.actorUserId, null);
  assert.deepEqual(audits[0]!.afterJson, { fromYear: 2040, created: 1 });
});

test('seeding again keeps the changes HR made', () =>
  rolledBack(async (tx) => {
    // Any version of the scope counts, not only the seed's version 1.
    const policyRow = await tx.leavePolicy.findFirstOrThrow({
      where: { code: 'CL', policyYear: '2026', employeeCategory: 'TEACHING' },
    });
    const edited = await tx.leavePolicy.update({
      where: { id: policyRow.id },
      data: {
        version: policyRow.version + 1,
        annualEntitlement: 9,
        approvalStatus: 'APPROVED',
        active: false,
      },
    });
    const type = await tx.leaveType.update({
      where: { code: 'EL' },
      data: { name: 'Privilege Leave', yearlyQuota: 21, carryForwardMax: 30 },
    });
    const group = await tx.employeePolicyGroup.update({
      where: { name: 'Teaching Faculty - Standard' },
      data: { description: 'Edited', active: false },
    });
    const mapping = await tx.onDutyDutyMapping.update({
      where: { dutyCategory: 'FDP_WORKSHOP' },
      data: { targetLeaveCode: 'ODE', title: 'Edited', active: false },
    });
    const count = await tx.leavePolicy.count();

    await seedReferenceData(tx as typeof prisma);

    assert.equal(await tx.leavePolicy.count(), count);
    assert.deepEqual(
      await tx.leavePolicy.findUnique({ where: { id: edited.id } }),
      edited,
    );
    assert.deepEqual(
      await tx.leaveType.findUnique({ where: { id: type.id } }),
      type,
    );
    assert.deepEqual(
      await tx.employeePolicyGroup.findUnique({ where: { id: group.id } }),
      group,
    );
    assert.deepEqual(
      await tx.onDutyDutyMapping.findUnique({ where: { id: mapping.id } }),
      mapping,
    );
  }));

test('HR saves policies from the web form; adjustments stay in scope', async (t) => {
  const app = await startTestApp();
  const seeded = await prisma.leavePolicy.findMany({
    where: { policyYear: '2026' },
  });
  const [hr, cse, ece] = [
    await app.person({
      key: 'lp-hr',
      role: 'HR Admin',
      code: 'JCET-LP-001',
      department: 'ADMIN',
    }),
    await app.person({
      key: 'lp-cse',
      role: 'HOD',
      code: 'JCET-LP-002',
      department: 'CSE',
    }),
    await app.person({
      key: 'lp-ece',
      role: 'Faculty',
      code: 'JCET-LP-003',
      department: 'ECE',
    }),
  ];
  t.after(async () => {
    for (const { id, ...data } of seeded) {
      await prisma.leavePolicy.update({ where: { id }, data });
    }
    const ids = [hr.id, cse.id, ece.id];
    await prisma.leaveBalanceAdjustment.deleteMany({
      where: { employeeId: { in: ids } },
    });
    await prisma.user.deleteMany({ where: { employeeId: { in: ids } } });
    await prisma.employee.deleteMany({ where: { id: { in: ids } } });
    await app.stop();
  });

  await t.test(
    'every built-in policy saves with the form payload',
    async () => {
      const list = await app.request(
        'GET',
        '/leave-policies?policyYear=2026',
        hr.token,
      );
      assert.ok(list.data.length >= 12);
      for (const row of list.data) {
        const saved = await app.request(
          'PATCH',
          `/leave-policies/${row.id}`,
          hr.token,
          {
            code: row.code,
            name: row.name,
            description: row.description,
            policyYear: row.policyYear,
            employeeCategory: row.employeeCategory,
            policyGroupId: row.policyGroupId,
            approvalStatus: row.approvalStatus,
            annualEntitlement: row.annualEntitlement,
            carryForwardAllowed: row.carryForwardAllowed,
            carryForwardLimit: row.carryForwardLimit,
            lapseAtYearEnd: !row.carryForwardAllowed,
            halfDayAllowed: row.halfDayAllowed,
            minimumNoticeDays: row.minimumNoticeDays,
            maximumConsecutiveDays: row.maximumConsecutiveDays,
            attendanceStatus: row.attendanceStatus,
            affectsTimetable: row.affectsTimetable,
            active: row.active,
            effectiveFrom: row.effectiveFrom.slice(0, 10),
          },
        );
        assert.equal(saved.status, 200, `${row.name}: ${saved.error?.message}`);
        // Saving without a change alters nothing but the version.
        const plain = (dto: Record<string, unknown>) => ({
          ...dto,
          version: 0,
          updatedAt: 0,
        });
        assert.deepEqual(plain(saved.data), plain(row));
      }
    },
  );

  await t.test('create, edit and delete each write an audit row', async () => {
    const type = await leaveType();
    const input = {
      code: type.code,
      name: 'Audited',
      policyYear: '2034',
      employeeCategory: 'TEACHING',
      effectiveFrom: '2034-01-01',
      maximumConsecutiveDays: null,
    };
    const unknown = await app.request('POST', '/leave-policies', hr.token, {
      ...input,
      code: 'NOSUCHTYPE',
    });
    assert.equal(unknown.status, 400);
    const created = await app.request(
      'POST',
      '/leave-policies',
      hr.token,
      input,
    );
    assert.equal(created.status, 201);
    assert.equal(created.data.leaveTypeId, type.id);
    const path = `/leave-policies/${created.data.id}`;

    await prisma.leavePolicy.update({
      where: { id: created.data.id },
      data: { leaveTypeId: null },
    });
    const edited = await app.request('PATCH', path, hr.token, {
      name: 'Audited again',
      entitlementUnit: 'CALENDAR_DAYS',
      maximumConsecutiveDays: null,
    });
    assert.equal(edited.status, 200);
    assert.equal(edited.data.leaveTypeId, type.id, 'fills the empty type');
    assert.equal(edited.data.entitlementUnit, 'CALENDAR_DAYS');
    assert.equal(edited.data.maximumConsecutiveDays, null);
    assert.equal(
      (
        await app.request('PATCH', path, hr.token, {
          entitlementUnit: 'WEEKS',
        })
      ).status,
      400,
    );
    assert.equal((await app.request('DELETE', path, hr.token)).status, 200);

    const audits = await prisma.auditLog.findMany({
      where: { resource: 'leave_policy', resourceId: created.data.id },
      orderBy: { createdAt: 'asc' },
    });
    assert.deepEqual(
      audits.map((row) => row.action),
      ['leave_policy.create', 'leave_policy.update', 'leave_policy.delete'],
    );
    const user = await prisma.user.findFirstOrThrow({
      where: { employeeId: hr.id },
    });
    assert.ok(audits.every((row) => row.actorUserId === user.id));
    const [, update] = audits as { beforeJson: any; afterJson: any }[]; // eslint-disable-line @typescript-eslint/no-explicit-any
    assert.equal(update!.beforeJson.name, 'Audited');
    assert.equal(update!.afterJson.name, 'Audited again');
  });

  await t.test('an HOD sees only their department’s adjustments', async () => {
    for (const employeeId of [cse.id, ece.id]) {
      const saved = await app.request('POST', '/leave-adjustments', hr.token, {
        employeeId,
        leaveCode: 'CL',
        policyYear: '2026',
        adjustmentType: 'CREDIT',
        days: 1,
        reason: 'Scope test',
      });
      assert.equal(saved.status, 201);
    }
    const seen = async (token: string, query = '') =>
      (await app.request('GET', `/leave-adjustments${query}`, token)).data.map(
        (row: { employeeId: string }) => row.employeeId,
      );
    assert.deepEqual(await seen(cse.token), [cse.id]);
    assert.deepEqual(await seen(cse.token, `?employeeId=${ece.id}`), []);
    assert.deepEqual(await seen(ece.token), [ece.id]);
    assert.equal((await seen(hr.token)).length, 2);

    for (const scope of ['department', 'own'] as const) {
      const lost: Access = { ...access, role: 'HOD', scope };
      assert.deepEqual(await first.listAdjustments(lost, {}), []);
      assert.deepEqual(await first.listPolicies(lost, {}), []);
      await assert.rejects(first.getApplicablePolicies(lost, ece.id), {
        status: 403,
      });
    }
  });
});
