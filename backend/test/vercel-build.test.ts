import assert from 'node:assert/strict';
import test from 'node:test';
import { assertProductionDatabaseUrl } from '../../scripts/vercel-build.mjs';

test('production Vercel build fails fast when DATABASE_URL is missing or localhost', () => {
  assert.throws(
    () => assertProductionDatabaseUrl({ VERCEL_ENV: 'production' }),
    /DATABASE_URL must be set to the Railway PostgreSQL public URL/,
  );
  assert.throws(
    () =>
      assertProductionDatabaseUrl({
        VERCEL_ENV: 'production',
        DATABASE_URL: 'postgresql://unused:unused@localhost:5432/unused',
      }),
    /DATABASE_URL must be set to the Railway PostgreSQL public URL/,
  );
  assert.doesNotThrow(() =>
    assertProductionDatabaseUrl({ VERCEL_ENV: 'preview' }),
  );
  assert.doesNotThrow(() =>
    assertProductionDatabaseUrl({
      VERCEL_ENV: 'production',
      DATABASE_URL:
        'postgresql://postgres:secret@monorail.proxy.rlwy.net:12345/railway',
    }),
  );
});
