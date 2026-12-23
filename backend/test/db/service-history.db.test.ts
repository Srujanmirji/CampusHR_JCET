// Runs only through `npm run test:db` (see test/db/run.ts).
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, describe, test } from 'node:test';
import { campusDay } from '../../src/common/campus-time.js';
import type { Prisma } from '../../src/generated/prisma/client.js';
import { createEmployeeBulkImportHandler } from '../../src/modules/employees/employee-bulk-import.js';
import {
  createEmployeeRepository,
  employeeSelect,
} from '../../src/modules/employees/employee.repository.js';
import { startTestApp } from './helpers.js';

const DAY_MS = 86_400_000;
const iso = (date: Date) => date.toISOString().slice(0, 10);
/** The campus date `offset` days from today. */
const day = (offset: number) =>
  iso(new Date(campusDay().getTime() + offset * DAY_MS));

describe('service history (PostgreSQL)', () => {
  let t: Awaited<ReturnType<typeof startTestApp>>;
  type Person = { id: string; token: string };
  let hr: Person, hod: Person, otherHod: Person, faculty: Person;
  let cse: number, ece: number, assistant: number, professor: number;
  let counter = 0;

  before(async () => {
    t = await startTestApp();
    cse = await t.department('CSE');
    ece = await t.department('ECE');
    assistant = await t.designation('Assistant Professor');
    professor = await t.designation('Professor');
    const person = (
      key: string,
      role: 'HR Admin' | 'HOD' | 'Faculty',
      department: string,
    ) => t.person({ key, role, code: `SH-${key}`.toUpperCase(), department });
    hr = await person('shhr', 'HR Admin', 'ADMIN');
    hod = await person('shhod', 'HOD', 'CSE');
    otherHod = await person('shhod2', 'HOD', 'ECE');
    faculty = await person('shfac', 'Faculty', 'CSE');
  });
  after(async () => {
    const mine = { email: { startsWith: 'sh' }, lastName: 'Test' };
    await t.prisma.onboardingCandidate.deleteMany({ where: mine });
    await t.prisma.user.deleteMany({
      where: { OR: [{ employee: mine }, { email: { startsWith: 'shhire' } }] },
    });
    await t.prisma.employee.deleteMany({ where: mine });
    await t.stop();
  });

  const newInput = (joiningDate: string) => {
    counter += 1;
    return {
      employeeCode: `SH-NEW-${counter}`,
      firstName: 'New',
      lastName: 'Test',
      email: `shnew${counter}@jcet.test`,
      departmentId: cse,
      designationId: assistant,
      employmentType: 'CONTRACT' as const,
      joiningDate,
    };
  };
  async function hire(joiningDate = '2020-06-01') {
    const created = await t.request(
      'POST',
      '/employees',
      hr.token,
      newInput(joiningDate),
    );
    assert.equal(created.status, 201);
    return created.data as { id: string; updatedAt: string };
  }
  /** Staff who were here before history was kept; `opening` is the first row. */
  async function existing(
    opening?: string,
    data: Partial<Prisma.EmployeeUncheckedCreateInput> = {},
  ) {
    const input = newInput('2020-06-01');
    const employee = await t.prisma.employee.create({
      data: {
        ...input,
        joiningDate: new Date(input.joiningDate),
        ...data,
        ...(opening && {
          serviceEvents: {
            create: {
              kind: 'OPENING',
              effectiveDate: new Date(opening),
              departmentId: cse,
              designationId: assistant,
              employmentType: 'CONTRACT',
            },
          },
        }),
      },
    });
    return employee;
  }
  const patch = (id: string, body: unknown, token = hr.token) =>
    t.request('PATCH', `/employees/${id}`, token, body);
  const add = (id: string, body: unknown, token = hr.token) =>
    t.request('POST', `/employees/${id}/service-history`, token, body);
  const pastPost = (effectiveDate: string, extra = {}) => ({
    kind: 'PAST',
    effectiveDate,
    departmentId: ece,
    designationId: assistant,
    employmentType: 'PROBATIONARY',
    ...extra,
  });
  /** [kind, date, designation] of every row, oldest first. */
  const history = async (id: string) => {
    const shown = await t.request(
      'GET',
      `/employees/${id}/service-history`,
      hr.token,
    );
    assert.equal(shown.status, 200);
    return (
      shown.data as {
        kind: string;
        effectiveDate: string;
        designation: { id: number };
      }[]
    ).map((row) => [row.kind, row.effectiveDate, row.designation.id]);
  };
  const succeeds = async (reply: ReturnType<typeof t.request>, status = 200) =>
    assert.equal((await reply).status, status);

  describe('writing history', () => {
    test('a new employee gets one joining row, and a phone change adds nothing', async () => {
      const { id } = await hire();
      const joined = [['JOINED', '2020-06-01', assistant]];
      assert.deepEqual(await history(id), joined);
      // The web form always sends the post and joining date as well.
      await succeeds(
        patch(id, {
          phone: '98450 11221',
          departmentId: cse,
          designationId: assistant,
          employmentType: 'CONTRACT',
          joiningDate: '2020-06-01',
        }),
      );
      assert.deepEqual(await history(id), joined);
    });

    test('completing onboarding adds one joining row', async () => {
      const created = await t.request('POST', '/onboarding', hr.token, {
        firstName: 'Hire',
        lastName: 'Test',
        email: 'shhire@jcet.test',
        phone: '9876543210',
        departmentId: cse,
        designationId: assistant,
        employmentType: 'PERMANENT',
        qualification: 'M.Tech',
        expectedJoiningDate: '2027-01-15',
      });
      const path = `/onboarding/${created.data.id}`;
      await succeeds(
        t.request('POST', `${path}/decision`, hod.token, {
          decision: 'APPROVED',
          updatedAt: created.data.updatedAt,
        }),
      );
      const done = await t.request('POST', `${path}/complete`, hr.token, {
        joiningDate: '2027-01-18',
        createLoginAccount: false,
      });
      assert.equal(done.status, 200);
      const rows = await t.prisma.employeeServiceEvent.findMany({
        where: { employeeId: done.data.employee.id },
      });
      assert.equal(rows.length, 1);
      assert.partialDeepStrictEqual(rows[0], {
        kind: 'JOINED',
        effectiveDate: new Date('2027-01-18'),
        departmentId: cse,
        designationId: assistant,
        employmentType: 'PERMANENT',
      });
      assert.ok(rows[0]!.recordedById, 'who recorded it is kept');
    });

    test('bulk import adds one joining row each, with its audit row', async () => {
      const imported = await t.request(
        'POST',
        '/employees/bulk-import',
        hr.token,
        {
          dryRun: false,
          rows: ['shbulk1', 'shbulk2'].map((key) => ({
            employeeCode: key.toUpperCase(),
            firstName: 'Bulk',
            lastName: 'Test',
            email: `${key}@jcet.test`,
            departmentCode: 'CSE',
            designationName: 'Professor',
            joiningDate: '2024-07-01',
          })),
        },
      );
      assert.equal(imported.status, 201);
      const staff = await t.prisma.employee.findMany({
        where: { email: { startsWith: 'shbulk' } },
      });
      assert.equal(staff.length, 2);
      for (const { id } of staff) {
        assert.deepEqual(await history(id), [
          ['JOINED', '2024-07-01', professor],
        ]);
      }
      assert.partialDeepStrictEqual(
        await t.prisma.auditLog.findFirstOrThrow({
          where: { action: 'employee.bulk_import' },
          orderBy: { createdAt: 'desc' },
        }),
        { afterJson: { createdCount: 2 } },
      );
    });

    test('a full bulk import needs three writes, all or nothing', async () => {
      const run = async (key: string, failAudit = false) => {
        const writes: string[] = [];
        const counted = t.prisma.$extends({
          query: {
            $allModels: {
              $allOperations({ model, operation, args, query }) {
                if (operation.startsWith('create')) {
                  writes.push(`${model}.${operation}`);
                }
                if (failAudit && model === 'AuditLog') {
                  throw new Error('audit failed');
                }
                return query(args);
              },
            },
          },
        }) as unknown as typeof t.prisma;
        const rows = Array.from({ length: 300 }, (_, index) => ({
          employeeCode: `${key}-${index}`,
          firstName: 'Bulk',
          lastName: 'Test',
          email: `${key}${index}@jcet.test`,
          departmentCode: 'CSE',
          designationName: 'Professor',
          joiningDate: '2024-07-01',
        }));
        const reply = {
          locals: { access: { userId: null } },
          status: () => reply,
          json: () => reply,
        };
        await createEmployeeBulkImportHandler(counted)(
          { body: { dryRun: false, rows } } as never,
          reply as never,
        );
        return writes;
      };
      const saved = (key: string) =>
        t.prisma.employee.count({
          where: {
            email: { startsWith: key },
            serviceEvents: { some: { kind: 'JOINED' } },
          },
        });
      // One write for each row ran out of time on a slow connection.
      assert.deepEqual(await run('shfull'), [
        'Employee.createMany',
        'EmployeeServiceEvent.createMany',
        'AuditLog.create',
      ]);
      assert.equal(await saved('shfull'), 300);
      await assert.rejects(run('shfail', true), { message: 'audit failed' });
      assert.equal(await saved('shfail'), 0);
    });

    test('archiving adds the leaving row, never before the last event', async () => {
      const left = await hire();
      await succeeds(t.request('DELETE', `/employees/${left.id}`, hr.token));
      // Archiving again changes nothing.
      await succeeds(t.request('DELETE', `/employees/${left.id}`, hr.token));
      assert.deepEqual(await history(left.id), [
        ['JOINED', '2020-06-01', assistant],
        ['LEFT', day(0), assistant],
      ]);

      const neverJoined = await hire(day(30));
      await succeeds(
        t.request('DELETE', `/employees/${neverJoined.id}`, hr.token),
      );
      assert.deepEqual(await history(neverJoined.id), [
        ['JOINED', day(30), assistant],
        ['LEFT', day(30), assistant],
      ]);

      const noHistory = await existing();
      await succeeds(
        t.request('DELETE', `/employees/${noHistory.id}`, hr.token),
      );
      assert.deepEqual(await history(noHistory.id), [
        ['OPENING', day(0), assistant],
        ['LEFT', day(0), assistant],
      ]);
    });

    test('a save that fails leaves neither the change nor the history row', async () => {
      // The audit row is written last, after the change and its history.
      const failing = t.prisma.$extends({
        query: {
          auditLog: {
            create() {
              throw new Error('audit failed');
            },
          },
        },
      }) as unknown as typeof t.prisma;
      const repo = createEmployeeRepository(failing);
      const audit = { actorUserId: null, action: 'test' };
      const refused = { message: 'audit failed' };
      const input = newInput('2020-06-01');
      await assert.rejects(
        repo.create({ ...input, joiningDate: new Date('2020-06-01') }, audit),
        refused,
      );
      assert.equal(
        await t.prisma.employee.count({ where: { email: input.email } }),
        0,
      );

      const { id } = await hire();
      const read = () =>
        t.prisma.employee.findUniqueOrThrow({
          where: { id },
          select: employeeSelect,
        });
      const saved = await read();
      await assert.rejects(
        repo.update(saved, { designationId: professor }, audit),
        refused,
      );
      await assert.rejects(repo.archive(saved, audit), refused);
      assert.deepEqual(await read(), saved);
      assert.equal((await history(id)).length, 1);
    });
  });

  describe('changing the post', () => {
    test('a new posting adds a row; a second one that day replaces it', async () => {
      const { id } = await hire();
      await succeeds(
        patch(id, {
          designationId: professor,
          effectiveDate: '2024-01-01',
          orderRef: 'JCET/EST/12',
        }),
      );
      assert.deepEqual(await history(id), [
        ['JOINED', '2020-06-01', assistant],
        ['CHANGED', '2024-01-01', professor],
      ]);
      const audit = await t.prisma.auditLog.findFirstOrThrow({
        where: { resourceId: id, action: 'employee.update' },
      });
      assert.match(JSON.stringify(audit.afterJson), /JCET\/EST\/12/);

      await succeeds(patch(id, { employmentType: 'PERMANENT' }));
      await succeeds(patch(id, { designationId: assistant }));
      assert.deepEqual(await history(id), [
        ['JOINED', '2020-06-01', assistant],
        ['CHANGED', '2024-01-01', professor],
        ['CHANGED', day(0), assistant],
      ]);
    });

    test('a posting cannot start in the future or before the last one', async () => {
      const { id } = await hire();
      const promote = (effectiveDate: string) =>
        patch(id, { designationId: professor, effectiveDate });
      await succeeds(promote(day(1)), 400);
      await succeeds(promote('2020-05-31'), 400);
      await succeeds(promote('2024-01-01'));
      await succeeds(
        patch(id, { designationId: assistant, effectiveDate: '2023-12-31' }),
        400,
      );
      assert.equal((await history(id)).length, 2);
      const saved = await t.request('GET', `/employees/${id}`, hr.token);
      assert.equal(saved.data.designation.id, professor);
    });

    test('a date or order number needs a change of post', async () => {
      const { id } = await hire();
      await succeeds(patch(id, { effectiveDate: '2024-01-01' }), 400);
      await succeeds(patch(id, { orderRef: 'X/1' }), 400);
    });

    test('an order dated before the opening row moves that row back', async () => {
      const { id } = await existing(day(0));
      await succeeds(add(id, pastPost('2022-01-01')), 201);
      const promote = (effectiveDate: string) =>
        patch(id, { designationId: professor, effectiveDate });
      await succeeds(promote('2020-06-01'), 400);
      await succeeds(promote('2022-01-01'), 400);
      await succeeds(promote('2024-03-01'));
      assert.deepEqual(await history(id), [
        ['PAST', '2022-01-01', assistant],
        ['OPENING', '2024-02-29', assistant],
        ['CHANGED', '2024-03-01', professor],
      ]);
    });

    test('staff with no history first get the post they held', async () => {
      const { id } = await existing();
      await succeeds(patch(id, { designationId: professor }));
      assert.deepEqual(await history(id), [
        ['OPENING', day(0), assistant],
        ['CHANGED', day(0), professor],
      ]);
    });

    test('a correction rewrites the latest row and adds none', async () => {
      const { id } = await hire();
      const correct = (body: object) =>
        patch(id, { ...body, correction: true });
      await succeeds(correct({ designationId: professor }));
      assert.deepEqual(await history(id), [
        ['JOINED', '2020-06-01', professor],
      ]);
      await succeeds(correct({ effectiveDate: '2021-01-01' }), 400);

      await succeeds(
        patch(id, { designationId: assistant, effectiveDate: '2024-01-01' }),
      );
      await succeeds(correct({ effectiveDate: '2020-05-31' }), 400);
      await succeeds(correct({ effectiveDate: day(1) }), 400);
      await succeeds(correct({ effectiveDate: '2023-06-01' }));
      assert.deepEqual(await history(id), [
        ['JOINED', '2020-06-01', professor],
        ['CHANGED', '2023-06-01', assistant],
      ]);

      // Not onto the day of the change before it.
      await succeeds(
        patch(id, { designationId: professor, effectiveDate: '2025-01-01' }),
      );
      await succeeds(correct({ effectiveDate: '2023-06-01' }), 400);
    });

    test('someone who has not joined yet can only be corrected', async () => {
      const { id } = await hire(day(30));
      await succeeds(patch(id, { designationId: professor }), 400);
      await succeeds(patch(id, { designationId: professor, correction: true }));
      assert.deepEqual(await history(id), [['JOINED', day(30), professor]]);
    });

    test('a changed joining date moves the first row', async () => {
      const { id } = await hire(day(30));
      for (const date of [day(45), day(-10)]) {
        await succeeds(patch(id, { joiningDate: date }));
        assert.deepEqual(await history(id), [['JOINED', date, assistant]]);
      }
      await succeeds(
        patch(id, { designationId: professor, effectiveDate: day(-5) }),
      );
      await succeeds(patch(id, { joiningDate: day(-4) }), 409);
      await succeeds(patch(id, { joiningDate: day(-6) }));
      assert.deepEqual(await history(id), [
        ['JOINED', day(-6), assistant],
        ['CHANGED', day(-5), professor],
      ]);

      // An opening row that never sat on the joining date stays.
      const old = await existing('2025-01-01');
      await succeeds(patch(old.id, { joiningDate: '2019-06-01' }));
      assert.deepEqual(await history(old.id), [
        ['OPENING', '2025-01-01', assistant],
      ]);
      await succeeds(patch(old.id, { joiningDate: '2025-01-02' }), 409);
    });

    test('a stale save is refused', async () => {
      const { id, updatedAt } = await hire();
      await succeeds(patch(id, { phone: '98450 11221', updatedAt }));
      const stale = await patch(id, { designationId: professor, updatedAt });
      assert.equal(stale.status, 409);
      assert.equal(stale.error?.code, 'RECORD_CHANGED');

      // An edit that lands between reading the record and saving it.
      const repo = createEmployeeRepository(t.prisma);
      const seen = await t.prisma.employee.findUniqueOrThrow({
        where: { id },
        select: employeeSelect,
      });
      await succeeds(patch(id, { phone: '98450 11222' }));
      const audit = { actorUserId: null, action: 'employee.update' };
      await assert.rejects(
        repo.update(seen, { designationId: professor }, audit),
        { status: 409 },
      );
      await assert.rejects(repo.archive(seen, audit), { status: 409 });
      assert.equal((await history(id)).length, 1);
    });

    test('own edits still work with and without updatedAt', async () => {
      await succeeds(
        patch(faculty.id, { phone: '98450 11223' }, faculty.token),
      );
      const own = await t.request(
        'GET',
        `/employees/${faculty.id}`,
        faculty.token,
      );
      const { updatedAt } = own.data;
      await succeeds(
        patch(faculty.id, { phone: '98450 11224', updatedAt }, faculty.token),
      );
      await succeeds(
        patch(
          faculty.id,
          { phone: '1234567', correction: true },
          faculty.token,
        ),
        403,
      );
    });
  });

  describe('history routes', () => {
    test('reading follows employee access; only HR adds or removes', async () => {
      const path = `/employees/${faculty.id}/service-history`;
      await succeeds(t.request('GET', path, faculty.token));
      await succeeds(t.request('GET', path, hod.token));
      await succeeds(t.request('GET', path, otherHod.token), 404);
      await succeeds(t.request('GET', path), 401);
      await succeeds(
        t.request('GET', `/employees/${hod.id}/service-history`, faculty.token),
        404,
      );
      for (const { token } of [faculty, hod]) {
        await succeeds(add(faculty.id, pastPost('2022-01-01'), token), 403);
        await succeeds(t.request('DELETE', `${path}/1`, token), 403);
      }
      await succeeds(add(randomUUID(), pastPost('2022-01-01')), 404);
    });

    test('an earlier post goes between joining and the latest event', async () => {
      const { id } = await hire();
      await succeeds(
        patch(id, { designationId: professor, effectiveDate: '2024-01-01' }),
      );
      for (const date of ['2020-05-31', '2024-01-01', '2024-01-02']) {
        await succeeds(add(id, pastPost(date)), 400);
      }
      await succeeds(add(id, pastPost('2020-06-01')), 409);
      await succeeds(
        add(id, pastPost('2022-01-01', { departmentId: 9999 })),
        400,
      );
      const added = await add(
        id,
        pastPost('2022-01-01', { orderRef: 'JCET/9' }),
      );
      assert.equal(added.status, 201);
      assert.partialDeepStrictEqual(added.data[1], {
        kind: 'PAST',
        effectiveDate: '2022-01-01',
        orderRef: 'JCET/9',
        department: { code: 'ECE' },
        employmentType: 'PROBATIONARY',
      });
      await succeeds(add(id, pastPost('2022-01-01')), 409);
      // The record itself did not change.
      const saved = await t.request('GET', `/employees/${id}`, hr.token);
      assert.equal(saved.data.designation.id, professor);
    });

    test('only an earlier post can be removed, and changes are audited', async () => {
      const { id } = await hire();
      const other = await hire();
      await succeeds(
        patch(id, { designationId: professor, effectiveDate: '2024-01-01' }),
      );
      const { data } = await add(id, pastPost('2022-01-01'));
      const [joined, past, changed] = data as { id: number }[];
      const remove = (eventId: number | string, employeeId = id) =>
        t.request(
          'DELETE',
          `/employees/${employeeId}/service-history/${eventId}`,
          hr.token,
        );
      await succeeds(remove(joined!.id), 409);
      await succeeds(remove(changed!.id), 409);
      await succeeds(remove(past!.id, other.id), 404);
      await succeeds(remove('abc'), 404);
      const removed = await remove(past!.id);
      assert.equal(removed.data.length, 2);
      await succeeds(remove(past!.id), 404);
      const audits = await t.prisma.auditLog.findMany({
        where: { resource: 'employee_service_event', resourceId: id },
        orderBy: { createdAt: 'asc' },
      });
      assert.deepEqual(
        audits.map((row) => row.action),
        ['employee.service_history.add', 'employee.service_history.remove'],
      );
    });

    test('HR adds a missing leaving date and can correct it', async () => {
      const leave = (id: string, effectiveDate: string) =>
        add(id, { kind: 'LEFT', effectiveDate });
      const { id } = await existing(undefined, { status: 'ARCHIVED' });
      await succeeds(add(id, pastPost('2021-01-01')), 409);
      await succeeds(leave(id, '2020-05-31'), 400);
      await succeeds(leave(id, day(1)), 400);
      await succeeds(leave(id, '2023-04-30'), 201);
      assert.deepEqual(await history(id), [
        ['OPENING', '2023-04-30', assistant],
        ['LEFT', '2023-04-30', assistant],
      ]);
      await succeeds(add(id, pastPost('2021-01-01')), 201);

      // The opening row can move back, but not past a real entry.
      await succeeds(leave(id, '2020-12-31'), 400);
      await succeeds(leave(id, day(1)), 400);
      const corrected = await add(id, {
        kind: 'LEFT',
        effectiveDate: '2022-05-31',
        orderRef: 'JCET/31',
      });
      assert.equal(corrected.status, 201);
      assert.equal(corrected.data.at(-1).orderRef, 'JCET/31');
      assert.deepEqual(await history(id), [
        ['PAST', '2021-01-01', assistant],
        ['OPENING', '2022-05-31', assistant],
        ['LEFT', '2022-05-31', assistant],
      ]);
      // It moves forward again too, if the earlier date was the mistake.
      await succeeds(leave(id, '2022-06-30'), 201);
      assert.deepEqual(await history(id), [
        ['PAST', '2021-01-01', assistant],
        ['OPENING', '2022-06-30', assistant],
        ['LEFT', '2022-06-30', assistant],
      ]);
      const audits = await t.prisma.auditLog.findMany({
        where: { resource: 'employee_service_event', resourceId: id },
        orderBy: { createdAt: 'asc' },
      });
      assert.deepEqual(
        audits.map((row) => row.action.split('.').at(-1)),
        ['add', 'add', 'correct', 'correct'],
      );
      // The old date is kept in the audit log.
      assert.match(JSON.stringify(audits[2]!.beforeJson), /2023-04-30/);
      assert.match(JSON.stringify(audits[2]!.afterJson), /2022-05-31/);
      await succeeds(
        add(id, { kind: 'LEFT', effectiveDate: '2022-01-01' }, hod.token),
        403,
      );

      const active = await hire();
      await succeeds(leave(active.id, day(0)), 409);
    });

    test('a leaving date never moves a real posting', async () => {
      const { id } = await hire();
      await succeeds(
        patch(id, { designationId: professor, effectiveDate: '2024-01-01' }),
      );
      await succeeds(t.request('DELETE', `/employees/${id}`, hr.token));
      await succeeds(
        add(id, { kind: 'LEFT', effectiveDate: '2023-12-31' }),
        400,
      );
      await succeeds(
        add(id, { kind: 'LEFT', effectiveDate: '2024-05-31' }),
        201,
      );
      assert.deepEqual(await history(id), [
        ['JOINED', '2020-06-01', assistant],
        ['CHANGED', '2024-01-01', professor],
        ['LEFT', '2024-05-31', professor],
      ]);
    });

    test('undoing a leaving date that was too early restores the opening row', async () => {
      const leave = (id: string, effectiveDate: string) =>
        add(id, { kind: 'LEFT', effectiveDate });
      // Records began 30 days ago, while this person still worked here.
      const { id } = await existing(day(-30));
      await t.prisma.employeeServiceEvent.updateMany({
        where: { employeeId: id },
        data: { createdAt: new Date(`${day(-30)}T06:00:00Z`) },
      });
      await succeeds(t.request('DELETE', `/employees/${id}`, hr.token));
      const left = (opening: string, leaving: string) => [
        ['OPENING', opening, assistant],
        ['LEFT', leaving, assistant],
      ];
      // A row on its own earlier day stays put.
      await succeeds(leave(id, day(-2)), 201);
      assert.deepEqual(await history(id), left(day(-30), day(-2)));
      await succeeds(leave(id, day(-300)), 201);
      assert.deepEqual(await history(id), left(day(-300), day(-300)));
      await succeeds(leave(id, day(-200)), 201);
      assert.deepEqual(await history(id), left(day(-200), day(-200)));
      await succeeds(leave(id, day(-3)), 201);
      assert.deepEqual(await history(id), left(day(-30), day(-3)));
    });

    test('a leaving date is not saved over one the editor did not see', async () => {
      const { id } = await existing(undefined, { status: 'ARCHIVED' });
      const leave = (
        effectiveDate: string,
        orderRef: string | null,
        previous?: { effectiveDate: string; orderRef: string | null } | null,
      ) => add(id, { kind: 'LEFT', effectiveDate, orderRef, previous });
      const stale = async (reply: ReturnType<typeof leave>) => {
        const { status, error } = await reply;
        assert.deepEqual([status, error?.code], [409, 'RECORD_CHANGED']);
      };
      const first = { effectiveDate: '2023-05-31', orderRef: null };
      const second = { effectiveDate: '2023-04-30', orderRef: 'B/1' };
      await stale(leave('2023-05-31', null, first));
      await succeeds(leave('2023-05-31', null, null), 201);
      // Someone else was adding it at the same time.
      await stale(leave('2023-01-31', null, null));
      await succeeds(leave('2023-04-30', 'B/1', first), 201);
      await stale(leave('2023-05-31', null, first));
      await stale(leave('2023-05-31', null, { ...second, orderRef: null }));
      const shown = await t.request(
        'GET',
        `/employees/${id}/service-history`,
        hr.token,
      );
      assert.partialDeepStrictEqual(shown.data.at(-1), second);
      await succeeds(leave('2023-05-31', null, second), 201);
      // Callers that do not say what they saw still work.
      await succeeds(leave('2023-05-30', null), 201);
    });
  });
});
