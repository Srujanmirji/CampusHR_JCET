import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import process from 'node:process';

process.env.EXPO_OS = 'ios';
globalThis.__DEV__ = true;
globalThis.expo = { EventEmitter: class {} };

const platform = { OS: 'ios' };
mock.module('react-native', {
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
  DOCUMENT_EXPIRY_WARNING_DAYS,
  getDocumentExpiryInfo,
} = await import('../lib/documents-api.ts');
const { homeNotificationRoute } = await import('../lib/home-api.ts');
const { ROLES } = await import('../lib/roles.ts');
const {
  getDepartmentAttendanceCorrections,
  reviewAttendanceCorrection,
} = await import('../lib/attendance-api.ts');
const { departmentAccess } = await import('../lib/hod-api.ts');
const { coverageUnavailable } = await import('../lib/substitution-api.ts');

const refDate = new Date('2026-11-01T18:30:00.000Z'); // UTC day = 2026-11-01

test('getDocumentExpiryInfo handles missing, invalid, and impossible dates as NO_EXPIRY', () => {
  for (const input of [null, undefined, '', '   ', 'not-a-date', '2026-02-30']) {
    const info = getDocumentExpiryInfo(input, refDate);
    assert.equal(info.status, 'NO_EXPIRY');
    assert.equal(info.label, 'No Expiry Date');
    assert.equal(info.daysRemaining, null);
    assert.equal(info.formattedDate, null);
  }
});

test('getDocumentExpiryInfo accurately classifies EXPIRED, EXPIRING_SOON boundaries, and VALID', () => {
  assert.equal(DOCUMENT_EXPIRY_WARNING_DAYS, 30);

  const expired = getDocumentExpiryInfo('2026-10-31T00:00:00.000Z', refDate);
  assert.equal(expired.status, 'EXPIRED');
  assert.equal(expired.label, 'Expired');
  assert.equal(expired.daysRemaining, -1);

  const today = getDocumentExpiryInfo('2026-11-01', refDate);
  assert.equal(today.status, 'EXPIRING_SOON');
  assert.equal(today.label, 'Expiring Soon (Today)');
  assert.equal(today.daysRemaining, 0);

  const boundary30 = getDocumentExpiryInfo('2026-12-01', refDate);
  assert.equal(boundary30.status, 'EXPIRING_SOON');
  assert.equal(boundary30.label, 'Expiring Soon (30d)');
  assert.equal(boundary30.daysRemaining, 30);

  const valid31 = getDocumentExpiryInfo('2026-12-02', refDate);
  assert.equal(valid31.status, 'VALID');
  assert.equal(valid31.label, 'Valid');
  assert.equal(valid31.daysRemaining, 31);
});

const facultyUser = {
  id: 'a0000000-0000-4000-8000-000000000011',
  email: 'faculty@jcethbl.edu.in',
  role: ROLES.FACULTY,
  permissions: [
    'leave.read.own',
    'attendance.read.own',
    'timetable.read.own',
    'substitution.read.own',
    'on_duty.read.own',
    'exam_duty.read.own',
    'work_assignment.read.own',
    'document.read.own',
    'academic_calendar.read.department',
    'circular.read.all',
    'notification.read.own',
  ],
  employeeId: 'b0000000-0000-4000-8000-000000000011',
  departmentId: 1,
};

const hodUser = {
  id: 'a0000000-0000-4000-8000-000000000012',
  email: 'hod@jcethbl.edu.in',
  role: ROLES.HOD,
  permissions: [
    'leave.read.department',
    'leave.approve.department',
    'attendance.read.department',
    'attendance_correction.approve.department',
    'on_duty.read.department',
    'on_duty.approve.department',
    'timetable.read.department',
    'substitution.read.department',
    'substitution.assign.department',
    'work_assignment.read.department',
    'work_assignment.assign.department',
    'workload.read.department',
    'document.read.own',
    'notification.read.own',
  ],
  employeeId: 'b0000000-0000-4000-8000-000000000012',
  departmentId: 1,
};

const principalUser = {
  id: 'a0000000-0000-4000-8000-000000000013',
  email: 'principal@jcethbl.edu.in',
  role: ROLES.PRINCIPAL,
  permissions: [
    'leave.read.all',
    'leave.approve.all',
    'attendance.read.all',
    'on_duty.read.all',
    'on_duty.approve.all',
    'exam_duty.read.all',
    'work_assignment.read.all',
    'work_assignment.assign.all',
    'academic_calendar.read.all',
    'circular.read.all',
    'notification.read.own',
  ],
  employeeId: null,
  departmentId: null,
};

const staffUser = {
  id: 'a0000000-0000-4000-8000-000000000014',
  email: 'staff@jcethbl.edu.in',
  role: ROLES.NON_TEACHING_STAFF,
  permissions: [
    'leave.read.own',
    'attendance.read.own',
    'on_duty.read.own',
    'work_assignment.read.own',
    'document.read.own',
    'academic_calendar.read.department',
    'circular.read.all',
    'notification.read.own',
  ],
  employeeId: 'b0000000-0000-4000-8000-000000000014',
  departmentId: 2,
};

test('homeNotificationRoute blocks signed-out users and unsafe URLs', () => {
  assert.equal(homeNotificationRoute('/leave', null), null);
  assert.equal(homeNotificationRoute('https://evil.example/leave', facultyUser), null);
  assert.equal(homeNotificationRoute('//evil.example', facultyUser), null);
  assert.equal(homeNotificationRoute('/unknown-route', facultyUser), null);
});

test('homeNotificationRoute maps role-appropriate screens and enforces restrictions', () => {
  const reqId = 'c0000000-0000-4000-8000-000000000099';

  // Faculty
  assert.equal(homeNotificationRoute('/leave', facultyUser), '/(tabs)/leave');
  assert.equal(
    homeNotificationRoute(`/leave?tab=requests&request=${reqId}`, facultyUser),
    `/leave/${reqId}`,
  );
  assert.equal(homeNotificationRoute('/attendance', facultyUser), '/(tabs)/attendance');
  assert.equal(homeNotificationRoute('/substitution', facultyUser), '/(tabs)/timetable');
  assert.equal(homeNotificationRoute('/exam-duty', facultyUser), '/exam-duty');
  assert.equal(homeNotificationRoute('/on-duty', facultyUser), '/on-duty');
  assert.equal(homeNotificationRoute('/work-assignments', facultyUser), '/work-assignments');
  // Links that name one request open it; a malformed id falls back to the list.
  const id = 'b0000000-0000-4000-8000-000000000123';
  assert.equal(homeNotificationRoute(`/on-duty?request=${id}`, facultyUser), `/on-duty?request=${id}`);
  assert.equal(
    homeNotificationRoute(`/work-assignments?assignment=${id}`, facultyUser),
    `/work-assignments?assignment=${id}`,
  );
  assert.equal(homeNotificationRoute('/on-duty?request=../../x', facultyUser), '/on-duty');
  assert.equal(homeNotificationRoute('/documents', facultyUser), '/documents');
  assert.equal(homeNotificationRoute('/academic-calendar', facultyUser), '/calendar');
  assert.equal(homeNotificationRoute('/circulars', facultyUser), '/circulars');

  // HOD
  assert.equal(homeNotificationRoute('/leave', hodUser), '/(tabs)/approvals');
  assert.equal(
    homeNotificationRoute('/attendance', hodUser),
    '/(tabs)/approvals?category=ATTENDANCE',
  );
  assert.equal(homeNotificationRoute('/substitution', hodUser), '/leave/coverage');

  // Principal (even with employeeId: null)
  assert.equal(homeNotificationRoute('/leave', principalUser), '/(tabs)/approvals');
  assert.equal(homeNotificationRoute('/on-duty', principalUser), '/on-duty');
  assert.equal(homeNotificationRoute('/attendance', principalUser), null);
  assert.equal(homeNotificationRoute('/timetable', principalUser), null);
  assert.equal(homeNotificationRoute('/documents', principalUser), null);

  // Non-Teaching Staff (teaching routes blocked!)
  assert.equal(homeNotificationRoute('/attendance', staffUser), '/(tabs)/attendance');
  assert.equal(homeNotificationRoute('/leave', staffUser), '/(tabs)/leave');
  assert.equal(homeNotificationRoute('/timetable', staffUser), null);
  assert.equal(homeNotificationRoute('/substitution', staffUser), null);
  assert.equal(homeNotificationRoute('/exam-duty', staffUser), null);
});

test('HOD Action Center helpers enforce role, department link, and permission boundaries', async () => {
  // departmentAccess requires HOD + departmentId
  assert.equal(departmentAccess(hodUser, 'workload.read'), 1);
  assert.throws(() => departmentAccess(facultyUser, 'workload.read'));
  assert.throws(() => departmentAccess(principalUser, 'workload.read'));
  assert.throws(() =>
    departmentAccess({ ...hodUser, departmentId: null }, 'workload.read'),
  );

  // coverageUnavailable blocks Faculty, Staff, Principal without assign.all, and unlinked HOD
  assert.equal(coverageUnavailable(hodUser, 'real-jwt'), null);
  assert.notEqual(coverageUnavailable(facultyUser, 'real-jwt'), null);
  assert.notEqual(coverageUnavailable(staffUser, 'real-jwt'), null);
  assert.notEqual(
    coverageUnavailable({ ...hodUser, departmentId: null }, 'real-jwt'),
    null,
  );

  // Attendance correction review & list enforce permissions
  await assert.rejects(
    getDepartmentAttendanceCorrections(
      { ...facultyUser, permissions: ['leave.read.own'] },
      'real-jwt',
      { status: 'PENDING' },
    ),
    /permission/,
  );
  await assert.rejects(
    reviewAttendanceCorrection(
      facultyUser,
      'real-jwt',
      'c0000000-0000-4000-8000-000000000001',
      { status: 'APPROVED' },
    ),
    /permission/,
  );
});
