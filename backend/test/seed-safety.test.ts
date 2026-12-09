import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const entry = fileURLToPath(
  new URL('../src/database/seed.ts', import.meta.url),
);
const postgres = 'postgresql://fixture@127.0.0.1:1/fixture';

test('optional demo seeding refuses unapproved targets before any database work', async (t) => {
  const targets = [
    ['production', { NODE_ENV: 'production' }],
    ['missing opt-in', { SEED_ALLOW_DEMO: 'false' }],
    [
      'non-local database',
      { DATABASE_URL: 'postgresql://fixture@example.invalid/fixture' },
    ],
    [
      'ambiguous connection',
      { DATABASE_URL: postgres + '?application_name=fixture' },
    ],
  ] as const;
  for (const [name, overrides] of targets) {
    await t.test(name, () => {
      const run = spawnSync(process.execPath, ['--import', 'tsx', entry], {
        env: {
          ...process.env,
          NODE_ENV: 'test',
          DATABASE_URL: postgres,
          SEED_ADMIN_EMAIL: 'local-fixture@example.test',
          SEED_ADMIN_PASSWORD: 'FixtureAdmin2026!',
          SEED_DEMO_PASSWORD: 'FixtureDemo2026!',
          SEED_ALLOW_DEMO: 'true',
          ...overrides,
        },
        encoding: 'utf8',
        timeout: 5000,
      });

      assert.equal(run.status, 1);
      assert.match(
        run.stderr,
        /Demo seeding requires an explicitly opted-in local PostgreSQL database/,
      );
    });
  }
});
