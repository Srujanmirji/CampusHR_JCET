import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  compareSemver,
  evaluateMobileVersionPolicy,
} from '../lib/app-version.ts';

test('compareSemver orders 3-part versions numerically', () => {
  assert.equal(compareSemver('0.1.0', '1.0.0'), -1);
  assert.equal(compareSemver('1.0.0', '1.0.0'), 0);
  assert.equal(compareSemver('1.2.0', '1.10.0'), -1);
  assert.equal(compareSemver('2.0.0', '1.9.9'), 1);
});

test('evaluateMobileVersionPolicy flags outdated APKs and strips unsafe download URLs', () => {
  assert.deepEqual(
    evaluateMobileVersionPolicy('0.1.0', {
      minMobileVersion: '1.0.0',
      downloadUrl: 'https://campushr-jcet.vercel.app/campushr.apk',
    }),
    {
      outdated: true,
      minMobileVersion: '1.0.0',
      downloadUrl: 'https://campushr-jcet.vercel.app/campushr.apk',
    },
  );
  assert.deepEqual(
    evaluateMobileVersionPolicy('1.0.0', {
      minMobileVersion: '1.0.0',
      downloadUrl: 'https://campushr-jcet.vercel.app/campushr.apk',
    }),
    {
      outdated: false,
      minMobileVersion: '1.0.0',
      downloadUrl: 'https://campushr-jcet.vercel.app/campushr.apk',
    },
  );
  assert.equal(
    evaluateMobileVersionPolicy('0.1.0', {
      minMobileVersion: '1.0.0',
      downloadUrl: 'http://insecure.example/app.apk',
    }).downloadUrl,
    null,
  );
  assert.equal(
    evaluateMobileVersionPolicy('0.1.0', {
      minMobileVersion: '1.0.0',
      downloadUrl: 'https://user:pass@evil.example/app.apk',
    }).downloadUrl,
    null,
  );
});
