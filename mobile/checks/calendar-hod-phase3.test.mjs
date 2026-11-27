import assert from 'node:assert/strict';
import { mock, test } from 'node:test';

process.env.EXPO_OS = 'ios';
globalThis.__DEV__ = true;
globalThis.expo = { EventEmitter: class {} };

const platform = { OS: 'ios' };
mock.module('react-native', {
  defaultExport: { Platform: platform },
  namedExports: { Platform: platform },
  exports: { Platform: platform, default: { Platform: platform } },
});
mock.module('expo-constants', { exports: { default: {} } });
mock.module('expo-secure-store', {
  exports: {
    WHEN_UNLOCKED_THIS_DEVICE_ONLY: 6,
    async getItemAsync() {
      return null;
    },
    async setItemAsync() {},
    async deleteItemAsync() {},
  },
});
mock.module('../lib/api-config.ts', {
  exports: { API_BASE_URL: 'https://api.test/api/v1' },
});

const {
  formatCalendarBadge,
  mergeUpcomingCalendarItems,
} = await import('../lib/calendar-api.ts');

test('mergeUpcomingCalendarItems merges, deduplicates, and sorts chronologically', () => {
  const overview = {
    currentAcademicYear: {
      id: 'ay-1',
      name: '2026-27',
      startDate: '2026-08-01',
      endDate: '2027-07-31',
    },
    currentSemester: {
      id: 'sem-1',
      name: 'Odd Semester',
      type: 'ODD',
      startDate: '2026-08-15',
      endDate: '2026-12-20',
    },
    semesterWorkingDays: 92,
    upcomingHolidays: [
      {
        id: 'ev-2',
        date: '2026-10-02T00:00:00.000Z',
        dayType: 'PUBLIC_HOLIDAY',
        title: 'Gandhi Jayanti',
        description: null,
        isWorkingDay: false,
        appliesToEmployeeType: null,
      },
      {
        id: 'ev-1',
        date: '2026-09-28T00:00:00.000Z',
        dayType: 'EXAMINATION',
        title: 'CIE-1 Assessment',
        description: null,
        isWorkingDay: true,
        appliesToEmployeeType: 'TEACHING',
      },
    ],
    upcomingAcademicEvents: [
      {
        id: 'ev-1',
        date: '2026-09-28T00:00:00.000Z',
        dayType: 'EXAMINATION',
        title: 'CIE-1 Assessment',
        description: null,
        isWorkingDay: true,
        appliesToEmployeeType: 'TEACHING',
      },
      {
        id: 'ev-3',
        date: '2026-11-14T00:00:00.000Z',
        dayType: 'ACADEMIC_EVENT',
        title: 'Tech Symposium',
        description: null,
        isWorkingDay: true,
        appliesToEmployeeType: null,
      },
    ],
    restrictedHolidaysCount: 2,
  };

  const merged = mergeUpcomingCalendarItems(overview);
  assert.equal(merged.length, 3);
  assert.deepEqual(
    merged.map((m) => m.id),
    ['ev-1', 'ev-2', 'ev-3'],
  );
  assert.equal(merged[0].badge, 'Exam');
  assert.equal(merged[1].badge, 'Holiday');
  assert.equal(merged[2].badge, 'Academic');
});

test('mergeUpcomingCalendarItems handles empty or null overview without inventing events', () => {
  assert.deepEqual(mergeUpcomingCalendarItems(null), []);
  assert.deepEqual(mergeUpcomingCalendarItems(undefined), []);
  assert.deepEqual(
    mergeUpcomingCalendarItems({
      currentAcademicYear: null,
      currentSemester: null,
      semesterWorkingDays: 0,
      upcomingHolidays: [],
      upcomingAcademicEvents: [],
      restrictedHolidaysCount: 0,
    }),
    [],
  );
});

test('formatCalendarBadge maps backend dayTypes cleanly', () => {
  assert.equal(formatCalendarBadge('PUBLIC_HOLIDAY'), 'Holiday');
  assert.equal(formatCalendarBadge('RESTRICTED_HOLIDAY'), 'Restricted');
  assert.equal(formatCalendarBadge('EXAMINATION'), 'Exam');
  assert.equal(formatCalendarBadge('VACATION'), 'Vacation');
  assert.equal(formatCalendarBadge('ACADEMIC_EVENT'), 'Academic');
  assert.equal(formatCalendarBadge('INSTITUTIONAL_EVENT'), 'Event');
});
