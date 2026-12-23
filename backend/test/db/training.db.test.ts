// Runs only through `npm run test:db` (see test/db/run.ts).
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { startTestApp } from './helpers.js';

describe('training records (PostgreSQL)', () => {
  let t: Awaited<ReturnType<typeof startTestApp>>;
  type Person = { id: string; token: string };
  let hod: Person, asha: Person, ravi: Person, clerk: Person, hr: Person;

  const course = {
    title: 'Laboratory safety',
    organiser: 'VTU',
    mode: 'OFFLINE',
    startDate: '2026-07-06',
    endDate: '2026-07-10',
    duration: 4.5,
    durationUnit: 'DAYS',
    certificateNumber: 'VTU/LS/118',
  };
  const url = (person: Person) => `/academic-records/${person.id}`;
  const add = (token: string, person: Person, change: object = {}) =>
    t.request('POST', `${url(person)}/trainings`, token, {
      ...course,
      ...change,
    });

  before(async () => {
    t = await startTestApp();
    const person = (
      key: string,
      role: Parameters<typeof t.person>[0]['role'],
      number: number,
      designation?: string,
    ) =>
      t.person({
        key,
        role,
        code: `TRN-00${number}`,
        department: 'CSE',
        designation,
      });
    hod = await person('trnhod', 'HOD', 1);
    asha = await person('trnasha', 'Faculty', 2);
    ravi = await person('trnravi', 'Faculty', 3);
    clerk = await person(
      'trnclerk',
      'Non-Teaching Staff',
      4,
      'Office Assistant',
    );
    hr = await person('trnhr', 'HR Admin', 5, 'Office Assistant');
  });
  after(async () => {
    const id = { in: [hod, asha, ravi, clerk, hr].map((p) => p.id) };
    await t.prisma.user.deleteMany({ where: { employeeId: id } });
    await t.prisma.employee.deleteMany({ where: { id } });
    await t.stop();
  });

  test('a non-teaching login adds, sees and removes its own training', async () => {
    const created = await add(clerk.token, clerk);
    assert.equal(created.status, 201);
    const { id, employeeId, ...saved } = created.data;
    assert.equal(employeeId, clerk.id);
    assert.deepEqual(saved, course);
    await add(clerk.token, clerk, {
      title: 'Newer course',
      startDate: '2026-08-03',
      endDate: '2026-08-07',
    });

    const list = await t.request('GET', url(clerk), clerk.token);
    assert.equal(list.status, 200);
    assert.deepEqual(
      list.data.trainings.map((row: { title: string }) => row.title),
      ['Newer course', course.title],
    );
    assert.deepEqual(list.data.trainings[1], created.data);
    assert.deepEqual(list.data.qualifications, []);

    const path = `${url(clerk)}/trainings/${id}`;
    assert.equal((await t.request('DELETE', path, clerk.token)).status, 204);
    assert.equal((await t.request('DELETE', path, clerk.token)).status, 404);
  });

  test("nobody but HR can change another person's training", async () => {
    const { data: record } = await add(hr.token, asha);
    for (const other of [hod, ravi, clerk]) {
      assert.equal((await add(other.token, asha)).status, 404);
      for (const owner of [asha, other])
        assert.equal(
          (
            await t.request(
              'DELETE',
              `${url(owner)}/trainings/${record.id}`,
              other.token,
            )
          ).status,
          404,
        );
    }
    // The HOD can still read their department's records; a colleague cannot.
    const read = await t.request('GET', url(asha), hod.token);
    assert.equal(read.data.trainings.length, 1);
    assert.equal((await t.request('GET', url(asha), ravi.token)).status, 404);
    assert.equal((await add('', asha)).status, 401);
  });

  test('bad dates and lengths are refused with 400', async () => {
    for (const change of [
      { endDate: '2026-07-01' },
      { endDate: '2999-01-01' },
      { duration: 6 },
      { startDate: '2026-02-30' },
    ])
      assert.equal((await add(asha.token, asha, change)).status, 400);
  });
});
