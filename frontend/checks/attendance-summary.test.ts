import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  attendanceWeek,
  collectAttendancePages,
  summarizeAttendance,
} from '../src/features/attendance/api/attendance-summary.ts';

test('attendance rate distinguishes empty results, measured zero, and half days', () => {
  assert.equal(summarizeAttendance([]).rate, null);
  assert.equal(summarizeAttendance([{ status: 'ABSENT' }]).rate, 0);
  assert.deepEqual(
    summarizeAttendance([
      { status: 'PRESENT' },
      { status: 'LATE' },
      { status: 'HALF_DAY' },
      { status: 'ON_LEAVE' },
      { status: 'ABSENT' },
      { status: 'PRESENT' },
    ]),
    {
      present: 3,
      absent: 1,
      onLeave: 1,
      late: 1,
      halfDay: 1,
      total: 6,
      rate: 58.3,
    },
  );
  assert.equal(attendanceWeek('2026-12-13')[0], '2026-12-07');
});

test('attendance pagination collects every page and handles empty results', async () => {
  const rows = await collectAttendancePages(async (page) => ({
    data: [{ id: String(page) }],
    meta: { page, total: 3, totalPages: 3 },
  }));
  assert.deepEqual(
    rows.map((row) => row.id),
    ['1', '2', '3'],
  );
  assert.deepEqual(
    await collectAttendancePages(async (page) => ({
      data: [],
      meta: { page, total: 0, totalPages: 1 },
    })),
    [],
  );
});

test('attendance pagination rejects partial, drifting, and failed responses', async () => {
  await assert.rejects(
    collectAttendancePages(async (page) => ({
      data: [{ id: 'duplicate' }],
      meta: { page, total: 2, totalPages: 2 },
    })),
    /completely/,
  );
  await assert.rejects(
    collectAttendancePages(async (page) => ({
      data: [],
      meta: { page, total: 5 - page, totalPages: 2 },
    })),
    /changed/,
  );
  await assert.rejects(
    collectAttendancePages(async (page) => {
      if (page === 2) throw new Error('Offline');
      return { data: [{ id: '1' }], meta: { page, total: 2, totalPages: 2 } };
    }),
    /Offline/,
  );
});
