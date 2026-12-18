import assert from 'node:assert/strict';
import { beforeEach, mock, test } from 'node:test';
import { homeUser, employeeId } from './home-fixtures.mjs';
const user = {
  ...homeUser,
  permissions: [
    ...homeUser.permissions,
    'employee.read.own',
    'employee.update.own',
  ],
};
let current, handler, calls;
mock.module('../lib/api-config.ts', {
  exports: { API_BASE_URL: 'https://api.test/api/v1' },
});
mock.module('../lib/session.ts', {
  exports: {
    getSession: () => current,
    apiFetch: async (path, init) => {
      calls.push({ path, init });
      return handler(path, init);
    },
  },
});
const profile = await import('../lib/profile-api.ts');
const employee = {
  id: employeeId,
  employeeCode: 'JCET-CSE-001',
  firstName: 'Dr. Ramesh',
  lastName: 'K',
  email: user.email,
  phone: null,
  department: { id: 1, code: 'CSE', name: 'Computer Science' },
  designation: { id: 1, name: 'Professor', category: 'TEACHING' },
  employmentType: 'PERMANENT',
  joiningDate: '2020-06-01',
  qualification: null,
  specialization: null,
  experienceYears: 6,
  status: 'ACTIVE',
};
const otherId = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
beforeEach(() => {
  current = { user, accessToken: 'rotated' };
  calls = [];
  handler = async () => globalThis.Response.json({ data: employee });
});
test('profile reads a linked own UUID and edits only phone, including clearing it', async () => {
  assert.equal((await profile.getOwnProfile(user, 'real')).id, employeeId);
  assert.equal(calls[0].path, `/employees/${employeeId}`);
  handler = async (_path, init) =>
    globalThis.Response.json({
      data: { ...employee, phone: JSON.parse(init.body).phone },
    });
  assert.equal(
    (await profile.saveOwnPhone(user, 'real', '+91 98765 43210')).phone,
    '+91 98765 43210',
  );
  assert.deepEqual(JSON.parse(calls[1].init.body), {
    phone: '+91 98765 43210',
  });
  assert.equal((await profile.saveOwnPhone(user, 'real', '')).phone, null);
  await assert.rejects(profile.saveOwnPhone(user, 'real', 'bad'));
  handler = async () =>
    globalThis.Response.json({ data: { ...employee, id: otherId } });
  await assert.rejects(
    profile.getOwnProfile(user, 'real'),
    /different employee/,
  );
});
test('no-link, forbidden, demo, expired and changed accounts do not make private requests', async () => {
  for (const [who, token] of [
    [{ ...user, employeeId: null }, 'real'],
    [{ ...user, permissions: [] }, 'real'],
    [user, 'demo-token'],
    [null, null],
  ]) {
    await assert.rejects(profile.getOwnProfile(who, token));
  }
  current.user = { ...user, id: otherId };
  await assert.rejects(profile.getOwnProfile(user, 'real'), /Session changed/);
  assert.deepEqual(calls, []);
});
