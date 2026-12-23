// Runs only through `npm run test:db` (see test/db/run.ts).
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, test } from 'node:test';
import { createPrismaClient } from '../../src/database/prisma.js';
import type { Prisma } from '../../src/generated/prisma/client.js';
import { sendStaffReminders } from '../../src/modules/employees/staff-reminders.js';
import {
  DEFAULT_INSTITUTION_SETTINGS,
  type InstitutionSettings,
} from '../../src/modules/settings/settings.schema.js';
import { startTestApp } from './helpers.js';

const day = (value: string) => new Date(`${value}T00:00:00Z`);

describe('staff dates and reminders (PostgreSQL)', () => {
  let t: Awaited<ReturnType<typeof startTestApp>>;
  type Person = { id: string; token: string };
  let hr: Person, principal: Person, hod: Person, asha: Person;
  let counter = 0;

  before(async () => {
    t = await startTestApp();
    const make = (
      key: string,
      role: Parameters<typeof t.person>[0]['role'],
      number: string,
    ) => t.person({ key, role, code: `REM-${number}`, department: 'ME' });
    hr = await make('remhr', 'HR Admin', '001');
    principal = await make('remprincipal', 'Principal', '002');
    hod = await make('remhod', 'HOD', '003');
    asha = await make('remasha', 'Faculty', '004');
  });
  after(async () => {
    const staff = { employeeCode: { startsWith: 'REM-' } };
    await t.prisma.notification.deleteMany({
      where: { kind: 'staff.reminder' },
    });
    await t.prisma.exitRequest.deleteMany({ where: { employee: staff } });
    await t.prisma.user.deleteMany({ where: { employee: staff } });
    await t.prisma.employee.deleteMany({ where: staff });
    await t.stop();
  });

  const patch = (person: Person, id: string, body: unknown) =>
    t.request('PATCH', `/employees/${id}`, person.token, body);
  const dates = {
    probationEndDate: '2021-06-01',
    contractEndDate: '2050-05-31',
    retirementDate: '2055-06-30',
  };

  describe('the three dates', () => {
    test('HR sets and clears them; everyone else is refused', async () => {
      const saved = await patch(hr, asha.id, dates);
      assert.equal(saved.status, 200);
      assert.partialDeepStrictEqual(saved.data, dates);
      const audit = await t.prisma.auditLog.findFirstOrThrow({
        where: { resourceId: asha.id, action: 'employee.update' },
        orderBy: { createdAt: 'desc' },
      });
      assert.match(JSON.stringify(audit.afterJson), /2050-05-31/);

      const cleared = await patch(hr, asha.id, { probationEndDate: null });
      assert.equal(cleared.data.probationEndDate, null);
      assert.equal(
        cleared.data.contractEndDate,
        dates.contractEndDate,
        'a date that was not sent stays',
      );
      assert.equal(
        (await patch(asha, asha.id, { retirementDate: '2060-01-01' })).status,
        403,
      );
    });

    test('only all-scope readers and the person see them', async () => {
      await patch(hr, asha.id, dates);
      await patch(hr, hod.id, dates);
      const get = async (person: Person, id: string) =>
        (await t.request('GET', `/employees/${id}`, person.token)).data;
      for (const person of [hr, principal, asha]) {
        assert.partialDeepStrictEqual(await get(person, asha.id), dates);
      }
      const seenByHod = await get(hod, asha.id);
      assert.equal(seenByHod.id, asha.id);
      for (const key of Object.keys(dates)) assert.ok(!(key in seenByHod), key);

      const listed = (
        await t.request('GET', '/employees?search=REM-', hod.token)
      ).data as Array<{ id: string }>;
      assert.partialDeepStrictEqual(
        listed.find(({ id }) => id === hod.id),
        dates,
        'an HOD sees their own',
      );
      const listedAsha = listed.find(({ id }) => id === asha.id)!;
      for (const key of Object.keys(dates)) {
        assert.ok(!(key in listedAsha), key);
      }
      // Saving their own phone number must not show less or more.
      const own = await patch(asha, asha.id, { phone: '98450 11221' });
      assert.partialDeepStrictEqual(own.data, dates);
    });

    test('none can be before the joining date', async () => {
      for (const key of Object.keys(dates)) {
        const early = await patch(hr, asha.id, { [key]: '2020-05-31' });
        assert.equal(early.status, 400, key);
        assert.match(early.error!.message, /joining date/);
        assert.equal(
          (await patch(hr, asha.id, { [key]: '2020-06-01' })).status,
          200,
          `${key} on the joining date`,
        );
      }
      await patch(hr, asha.id, dates);
      // Moving the joining date past a saved date is the same mistake.
      const moved = await patch(hr, asha.id, { joiningDate: '2021-06-02' });
      assert.equal(moved.status, 400);
      const both = await patch(hr, asha.id, {
        joiningDate: '2021-06-02',
        probationEndDate: '2022-06-01',
      });
      assert.equal(both.status, 200);
    });

    test('adding or importing staff can set them', async () => {
      const row = {
        employeeCode: 'REM-010',
        firstName: 'Added',
        lastName: 'Test',
        email: 'rem.added@jcet.test',
        employmentType: 'CONTRACT',
        joiningDate: '2026-07-01',
      };
      const post = {
        departmentId: await t.department('ME'),
        designationId: await t.designation('Assistant Professor'),
      };
      const add = (contractEndDate: string) =>
        t.request('POST', '/employees', hr.token, {
          ...row,
          ...post,
          contractEndDate,
        });
      assert.equal((await add('2026-06-30')).status, 400);
      const added = await add('2027-06-30');
      assert.equal(added.status, 201);
      assert.equal(added.data.contractEndDate, '2027-06-30');
      assert.equal(added.data.retirementDate, null);

      const names = {
        departmentCode: 'ME',
        designationName: 'Assistant Professor',
      };
      const imported = await t.request(
        'POST',
        '/employees/bulk-import',
        hr.token,
        {
          dryRun: false,
          rows: [
            {
              ...row,
              ...names,
              employeeCode: 'REM-011',
              email: 'rem.imported@jcet.test',
              contractEndDate: '2027-06-30',
              retirementDate: '',
            },
            {
              ...row,
              ...names,
              employeeCode: 'REM-012',
              email: 'rem.early@jcet.test',
              retirementDate: '2026-06-30',
            },
          ],
        },
      );
      assert.equal(imported.status, 201);
      assert.deepEqual(
        imported.data.results.map((r: { status: string }) => r.status),
        ['CREATED', 'ERROR'],
      );
      const saved = await t.prisma.employee.findUniqueOrThrow({
        where: { employeeCode: 'REM-011' },
      });
      assert.deepEqual(saved.contractEndDate, day('2027-06-30'));
      assert.equal(saved.retirementDate, null);
    });
  });

  describe('reminders', () => {
    // 02:30 on 2 March at the college, when the UTC date is still 1 March.
    const now = new Date('2045-03-01T21:00:00Z');
    const send = (client = t.prisma) => sendStaffReminders(client, now);

    async function staff(data: Partial<Prisma.EmployeeUncheckedCreateInput>) {
      counter += 1;
      return t.prisma.employee.create({
        data: {
          employeeCode: `REM-1${String(counter).padStart(2, '0')}`,
          firstName: 'Due',
          lastName: `Person${counter}`,
          email: `rem.due${counter}@jcet.test`,
          departmentId: await t.department('ME'),
          designationId: await t.designation('Assistant Professor'),
          employmentType: 'CONTRACT',
          joiningDate: day('2020-06-01'),
          ...data,
        },
      });
    }
    /** What HR was told about this person. */
    async function told(
      employee: { id: string; link?: string },
      person: Person = hr,
    ) {
      return t.prisma.notification.findMany({
        where: {
          user: { employeeId: person.id },
          link: employee.link ?? `/employees?employee=${employee.id}`,
        },
        orderBy: { createdAt: 'asc' },
      });
    }
    const claims = (employee: { id: string }) =>
      t.prisma.staffReminder.count({ where: { employeeId: employee.id } });

    beforeEach(async () => {
      // Earlier tests' people are not due again.
      await t.prisma.employee.updateMany({
        where: { employeeCode: { startsWith: 'REM-1' } },
        data: { status: 'ARCHIVED' },
      });
    });

    test('each date is announced within its own window, by the campus date', async () => {
      const due = [
        await staff({ probationEndDate: day('2045-04-01') }), // 30 days
        await staff({ contractEndDate: day('2045-05-01') }), // 60 days
        await staff({ retirementDate: day('2045-08-29') }), // 180 days
        await staff({ probationEndDate: day('2045-03-02') }), // today
      ];
      const notDue = [
        await staff({ probationEndDate: day('2045-04-02') }),
        await staff({ contractEndDate: day('2045-05-02') }),
        await staff({ retirementDate: day('2045-08-30') }),
        await staff({
          probationEndDate: day('2045-03-01'),
          contractEndDate: day('2045-03-01'),
          retirementDate: day('2045-03-01'),
        }),
        await staff({}),
        await staff({
          status: 'ARCHIVED',
          contractEndDate: day('2045-03-10'),
        }),
      ];
      assert.equal(await send(), 4);
      const titles = [
        'Probation ends soon',
        'Contract ends soon',
        'Retirement is coming up',
        'Probation ends soon',
      ];
      for (const [i, employee] of due.entries()) {
        const notes = await told(employee);
        assert.deepEqual(
          notes.map((note) => [note.kind, note.title]),
          [['staff.reminder', titles[i]]],
        );
        assert.ok(notes[0]!.body.includes(employee.employeeCode));
      }
      assert.match((await told(due[0]!))[0]!.body, /1 Apr 2045/);
      assert.equal((await told(due[0]!, principal)).length, 0, 'HR only');
      for (const employee of notDue) {
        assert.equal((await told(employee)).length, 0, employee.employeeCode);
        assert.equal(await claims(employee), 0);
      }
    });

    test('a date is announced once, however often and at the same time it runs', async () => {
      const second = createPrismaClient(process.env.DATABASE_URL!);
      try {
        const employee = await staff({ contractEndDate: day('2045-04-10') });
        const sent = await Promise.all([send(), send(second)]);
        assert.deepEqual(sent.sort(), [0, 1]);
        assert.equal(await send(), 0);
        assert.equal((await told(employee)).length, 1);

        await t.prisma.employee.update({
          where: { id: employee.id },
          data: { contractEndDate: day('2045-04-20') },
        });
        assert.equal(await send(), 1, 'a changed date is new');
        assert.equal(await send(), 0);
        assert.equal((await told(employee)).length, 2);
      } finally {
        await second.$disconnect();
      }
    });

    test('a failed notice leaves no trace, so the next run sends it', async () => {
      const employee = await staff({ contractEndDate: day('2045-04-10') });
      const failing = t.prisma.$extends({
        query: {
          notification: {
            async createMany() {
              throw new Error('insert failed');
            },
          },
        },
      });
      await assert.rejects(
        send(failing as unknown as typeof t.prisma),
        /insert failed/,
      );
      assert.equal(await claims(employee), 0);
      assert.equal(await send(), 1);
      assert.equal((await told(employee)).length, 1);
    });

    test('with no HR Admin nothing is recorded, so it tries again', async () => {
      const employee = await staff({ contractEndDate: day('2045-04-10') });
      const admins = await t.prisma.user.findMany({
        where: { status: 'ACTIVE', role: { name: 'HR Admin' } },
        select: { id: true },
      });
      const setStatus = (status: 'ACTIVE' | 'INACTIVE') =>
        t.prisma.user.updateMany({
          where: { id: { in: admins.map(({ id }) => id) } },
          data: { status },
        });
      await setStatus('INACTIVE');
      try {
        assert.equal(await send(), 0);
        assert.equal(await claims(employee), 0);
      } finally {
        await setStatus('ACTIVE');
      }
      assert.equal(await send(), 1);
    });

    test('with in-app notices off nothing is recorded either', async () => {
      const employee = await staff({ contractEndDate: day('2045-04-10') });
      const where = { id: 'default' };
      const original = await t.prisma.institutionConfig.findUnique({ where });
      const settings: InstitutionSettings = {
        ...DEFAULT_INSTITUTION_SETTINGS,
        notifications: {
          ...DEFAULT_INSTITUTION_SETTINGS.notifications,
          inAppNotifications: false,
        },
      };
      await t.prisma.institutionConfig.upsert({
        where,
        create: { ...where, settings },
        update: { settings },
      });
      try {
        assert.equal(await send(), 0);
        assert.equal(await claims(employee), 0);
      } finally {
        if (original) {
          await t.prisma.institutionConfig.update({
            where,
            data: { settings: original.settings as Prisma.InputJsonValue },
          });
        } else {
          await t.prisma.institutionConfig.delete({ where });
        }
      }
      assert.equal(await send(), 1);
    });

    test('an approved exit is announced once its last working day has passed', async () => {
      const exit = async (
        lastWorkingDay: string,
        status: 'APPROVED' | 'PENDING' | 'COMPLETED' = 'APPROVED',
        data: Parameters<typeof staff>[0] = {},
      ) => {
        const employee = await staff(data);
        const { id } = await t.prisma.exitRequest.create({
          data: {
            employeeId: employee.id,
            type: 'TERMINATION',
            reason: 'Private reason',
            noticeDate: day('2045-01-01'),
            lastWorkingDay: day(lastWorkingDay),
            status,
            approver: 'PRINCIPAL',
          },
        });
        return { id: employee.id, link: `/exits?exit=${id}` };
      };
      const overdue = await exit('2045-03-01');
      const others = [
        await exit('2045-03-02'), // still their last day
        await exit('2045-02-01', 'PENDING'),
        await exit('2045-02-01', 'COMPLETED'),
        await exit('2045-02-01', 'APPROVED', { status: 'ARCHIVED' }),
      ];
      assert.equal(await send(), 1);
      assert.equal(await send(), 0);
      const [note] = await told(overdue);
      assert.equal(note!.title, 'Last working day has passed');
      assert.match(note!.body, /1 Mar 2045/);
      assert.doesNotMatch(note!.body, /private|terminat/i);
      for (const employee of others) {
        assert.equal((await told(employee)).length, 0);
      }
    });
  });
});
