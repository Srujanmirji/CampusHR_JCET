import assert from 'node:assert/strict';
import test from 'node:test';
import {
  isRegisteredSpaRoute,
  REGISTERED_SPA_ROUTES,
} from '../src/app.js';

test('SPA fallback allows registered workspace routes and rejects unknown paths and discovery files', () => {
  for (const route of [
    '/',
    '/login',
    '/login/',
    '/forgot-password',
    '/reset-password',
    '/dashboard',
    '/employees',
    '/leave',
    '/reports',
    '/accreditation',
    '/helpdesk',
    '/audit-logs',
    '/settings',
  ]) {
    assert.equal(isRegisteredSpaRoute(route), true, `Expected ${route} to match`);
  }

  for (const nonRoute of [
    '/does-not-exist',
    '/robots.txt',
    '/sitemap.xml',
    '/.well-known/security.txt',
    '/assets/missing.js',
    '/api/v1/health',
  ]) {
    assert.equal(
      isRegisteredSpaRoute(nonRoute),
      false,
      `Expected ${nonRoute} to return 404 instead of SPA index.html`,
    );
  }

  assert.equal(REGISTERED_SPA_ROUTES.size, 25);
});
