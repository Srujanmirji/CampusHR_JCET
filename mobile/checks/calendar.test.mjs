import assert from 'node:assert/strict';
import { mock, test } from 'node:test';

let respond;
const apiFetch = mock.fn((path) => respond(path));
mock.module('../lib/session.ts', { exports: { apiFetch } });

const {
  fetchMobileCalendarDays,
  fetchMobileCalendarOverview,
  fetchMobileRestrictedHolidays,
} = await import('../lib/calendar-api.ts');

const queries = [
  fetchMobileCalendarOverview,
  () => fetchMobileCalendarDays('2026-12'),
  fetchMobileRestrictedHolidays,
];

test('calendar requests expose transport failures and HTTP failures', async () => {
  respond = () => Promise.reject(new Error('Network unavailable'));
  for (const query of queries) await assert.rejects(query(), /Network unavailable/);

  respond = () => Promise.resolve(new globalThis.Response(null, { status: 503 }));
  for (const query of queries) await assert.rejects(query(), /Could not load/);
});

test('calendar only treats valid successful payloads as empty', async () => {
  const overview = {
    currentAcademicYear: null,
    currentSemester: null,
    semesterWorkingDays: 0,
    upcomingHolidays: [],
    upcomingAcademicEvents: [],
    restrictedHolidaysCount: 0,
  };
  respond = async (path) => globalThis.Response.json(
    path.endsWith('/overview') ? overview : path.startsWith('/academic-calendar') ? { data: [] } : [],
  );
  assert.deepEqual(await fetchMobileCalendarOverview(), overview);
  assert.deepEqual(await fetchMobileCalendarDays('2026-12'), []);
  assert.equal(apiFetch.mock.calls.at(-1).arguments[0], '/academic-calendar?month=2026-12&pageSize=100');
  assert.deepEqual(await fetchMobileRestrictedHolidays(), []);

  respond = async () => globalThis.Response.json({});
  for (const query of queries) await assert.rejects(query(), /Unexpected/);
});
