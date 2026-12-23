import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, test } from 'node:test';
import { createPrismaClient } from '../../src/database/prisma.js';
import type { Access } from '../../src/modules/auth/auth.service.js';
import { createLeavePolicyRepository } from '../../src/modules/leave/leave-policy.repository.js';
import { createLeavePolicyService } from '../../src/modules/leave/leave-policy.service.js';
import { createLeaveRepository } from '../../src/modules/leave/leave.repository.js';
import type { CreateLeavePolicyInput } from '../../src/modules/leave/leave-policy.schema.js';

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

after(async () => {
  await Promise.all([prisma.$disconnect(), secondPrisma.$disconnect()]);
});

function policy(): CreateLeavePolicyInput {
  return {
    code: `TX-${randomUUID().slice(0, 12)}`,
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
  const input = policy();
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
  const input = policy();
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
  const input = policy();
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
