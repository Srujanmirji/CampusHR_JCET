import assert from 'node:assert/strict';
import { afterEach, beforeEach, mock, test } from 'node:test';
import { homeUser } from './home-fixtures.mjs';
let state,
  listener,
  refreshes = 0,
  closeController;
mock.module('../lib/api-config.ts', {
  exports: { API_BASE_URL: 'https://api.test/api/v1' },
});
mock.module('../lib/session.ts', {
  exports: {
    apiFetch: () => {},
    getSession: () => state,
    subscribeSession: (fn) => {
      listener = fn;
      return () => {
        listener = undefined;
      };
    },
    refreshIfExpired: async () => {
      refreshes++;
    },
    refreshSession: async () => {},
  },
});
const { startNotificationSync } = await import('../lib/notifications-live.ts');
const login = (patch = {}) => {
  state = {
    status: 'signedIn',
    user: homeUser,
    accessToken: 'token',
    ...patch,
  };
  listener?.();
};
beforeEach(() => {
  mock.timers.enable({ apis: ['setInterval'] });
});
afterEach(() => {
  closeController?.();
  closeController = undefined;
  refreshes = 0;
  mock.timers.reset();
});
test('signed-out, demo and permissionless accounts do not poll; eligible accounts fetch immediately and every 30s', () => {
  state = { status: 'signedOut', user: null, accessToken: null };
  const changed = [];
  const statuses = [];
  const sync = startNotificationSync(
    (id) => changed.push(id),
    (s) => statuses.push(s),
  );
  closeController = sync.close;
  login({ accessToken: 'demo-token' });
  login({ user: { ...homeUser, permissions: [] } });
  mock.timers.tick(30000);
  assert.equal(changed.length, 0);
  assert.equal(statuses.at(-1), 'off');
  login();
  assert.deepEqual(changed, [homeUser.id]);
  assert.equal(statuses.at(-1), 'connected');
  mock.timers.tick(30000);
  assert.equal(changed.length, 2);
  login({ status: 'signedOut', user: null, accessToken: null });
  assert.equal(statuses.at(-1), 'off');
  mock.timers.tick(30000);
  assert.equal(changed.length, 2);
});
test('account switch refetches only for the current account', () => {
  login();
  const changed = [];
  const sync = startNotificationSync(
    (id) => changed.push(id),
    () => {},
  );
  closeController = sync.close;
  const other = '22222222-2222-4222-8222-222222222222';
  login({ user: { ...homeUser, id: other } });
  mock.timers.tick(30000);
  assert.deepEqual(changed, [homeUser.id, other, other]);
  sync.close();
  assert.equal(listener, undefined);
  mock.timers.tick(30000);
  assert.equal(changed.length, 3);
});
test('background stops polling; foreground renews then refetches immediately', async () => {
  login();
  const changed = [];
  const sync = startNotificationSync(
    (id) => changed.push(id),
    () => {},
  );
  closeController = sync.close;
  await sync.setActive(false);
  mock.timers.tick(30000);
  assert.equal(changed.length, 1);
  await sync.setActive(true);
  assert.equal(refreshes, 1);
  assert.equal(changed.length, 2);
  sync.close();
  await sync.setActive(true);
  assert.equal(changed.length, 2);
  assert.equal(refreshes, 1);
});
test('idle foreground sessions check local token expiry; background and stopped controllers do not renew', async () => {
  login();
  const sync = startNotificationSync(
    () => {},
    () => {},
  );
  closeController = sync.close;
  mock.timers.tick(60000);
  await Promise.resolve();
  assert.equal(refreshes, 1);
  await sync.setActive(false);
  mock.timers.tick(60000);
  await Promise.resolve();
  assert.equal(refreshes, 1);
  sync.close();
  mock.timers.tick(60000);
  assert.equal(refreshes, 1);
});
