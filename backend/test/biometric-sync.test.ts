import assert from 'node:assert/strict';
import test from 'node:test';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import express from 'express';
import { envSchema } from '../src/config/env.js';
import { errorHandler } from '../src/middleware/error.js';
import { createAttendanceRouter } from '../src/modules/attendance/attendance.routes.js';
import { createAuthService } from '../src/modules/auth/auth.service.js';
import { createMemoryAuthRepository } from './fakes.js';
import { createMemoryAttendanceRepository } from './attendance-memory.js';
import { createAttendanceService } from '../src/modules/attendance/attendance.service.js';

test('syncBiometricPunches processes check-in, check-out and status correctly', async () => {
  const repo = createMemoryAttendanceRepository();
  const service = createAttendanceService(repo);

  // 1. Sync batch of punches for JCET-CSE-001: 09:05 AM (check-in) and 17:15 PM (check-out)
  const result = await service.syncBiometricPunches({
    deviceId: 'JCET-BIO-01',
    location: 'Main Gate Terminal',
    punches: [
      {
        employeeCode: 'JCET-CSE-001',
        timestamp: '2026-11-04T09:05:00.000+05:30',
        punchType: 'AUTO',
        verificationType: 'FINGERPRINT',
      },
      {
        employeeCode: 'JCET-CSE-001',
        timestamp: '2026-11-04T17:15:00.000+05:30',
        punchType: 'AUTO',
        verificationType: 'FINGERPRINT',
      },
    ],
  });

  assert.equal(result.syncedCount, 2);
  assert.equal(result.unmatchedCount, 0);
  assert.equal(result.recordsCreatedOrUpdated, 1);
  assert.equal(result.deviceId, 'JCET-BIO-01');

  // Verify the record in repository
  const date = new Date(Date.UTC(2026, 10, 4));
  const record = await repo.findByEmployeeAndDate('emp-1', date);
  assert.ok(record);
  assert.equal(record.status, 'PRESENT');
  assert.equal(record.source, 'BIOMETRIC');
  assert.ok(record.checkIn);
  assert.ok(record.checkOut);
  assert.equal(record.checkIn.toISOString(), '2026-11-04T03:35:00.000Z');
  assert.equal(record.checkOut.toISOString(), '2026-11-04T11:45:00.000Z');
});

test('syncBiometricPunches marks LATE when punch is after grace period', async () => {
  const repo = createMemoryAttendanceRepository();
  const service = createAttendanceService(repo);

  // Work start 09:00 + 15m grace = 09:15 cutoff. Punch at 09:30 AM should be LATE.
  await service.syncBiometricPunches({
    deviceId: 'JCET-BIO-02',
    punches: [
      {
        employeeCode: 'JCET-CSE-001',
        timestamp: '2026-11-04T09:30:00.000+05:30',
        punchType: 'AUTO',
      },
      {
        employeeCode: 'JCET-CSE-001',
        timestamp: '2026-11-04T17:00:00.000+05:30',
        punchType: 'AUTO',
      },
    ],
  });

  const date = new Date(Date.UTC(2026, 10, 4));
  const record = await repo.findByEmployeeAndDate('emp-1', date);
  assert.ok(record);
  assert.equal(record.status, 'LATE');
});

test('syncBiometricPunches marks HALF_DAY when work duration is less than 4 hours', async () => {
  const repo = createMemoryAttendanceRepository();
  const service = createAttendanceService(repo);

  // Check-in at 09:00, check-out at 12:00 (3 hours < 4 hour half-day threshold)
  await service.syncBiometricPunches({
    deviceId: 'JCET-BIO-03',
    punches: [
      {
        employeeCode: 'JCET-CSE-001',
        timestamp: '2026-11-04T09:00:00.000+05:30',
        punchType: 'AUTO',
      },
      {
        employeeCode: 'JCET-CSE-001',
        timestamp: '2026-11-04T12:00:00.000+05:30',
        punchType: 'AUTO',
      },
    ],
  });

  const date = new Date(Date.UTC(2026, 10, 4));
  const record = await repo.findByEmployeeAndDate('emp-1', date);
  assert.ok(record);
  assert.equal(record.status, 'HALF_DAY');
});

test('syncBiometricPunches identifies and reports unmatched employee codes', async () => {
  const repo = createMemoryAttendanceRepository();
  const service = createAttendanceService(repo);

  const result = await service.syncBiometricPunches({
    deviceId: 'JCET-BIO-01',
    punches: [
      {
        employeeCode: 'JCET-CSE-001',
        timestamp: '2026-11-04T09:00:00.000+05:30',
        punchType: 'AUTO',
      },
      {
        employeeCode: 'NON_EXISTENT_CODE_999',
        timestamp: '2026-11-04T09:02:00.000+05:30',
        punchType: 'AUTO',
      },
    ],
  });

  assert.equal(result.syncedCount, 1);
  assert.equal(result.unmatchedCount, 1);
  assert.deepEqual(result.unmatchedCodes, ['NON_EXISTENT_CODE_999']);
});

test('importBiometricRows ingests batch log rows from external attendance systems', async () => {
  const repo = createMemoryAttendanceRepository();
  const service = createAttendanceService(repo);

  const result = await service.importBiometricRows({
    deviceId: 'eTimeTrackLite_Export',
    rows: [
      {
        employeeCode: 'JCET-CSE-001',
        date: '2026-11-03',
        checkIn: '2026-11-03T08:55:00.000+05:30',
        checkOut: '2026-11-03T17:05:00.000+05:30',
        status: 'PRESENT',
        notes: 'Monthly batch log import',
      },
      {
        employeeCode: 'GHOST_STAFF',
        date: '2026-11-03',
      },
    ],
  });

  assert.equal(result.importedCount, 1);
  assert.equal(result.unmatchedCount, 1);
  assert.deepEqual(result.unmatchedCodes, ['GHOST_STAFF']);
  assert.equal(result.recordsCreatedOrUpdated, 1);

  const date = new Date(Date.UTC(2026, 10, 3));
  const record = await repo.findByEmployeeAndDate('emp-1', date);
  assert.ok(record);
  assert.equal(record.status, 'PRESENT');
  assert.equal(record.source, 'BIOMETRIC');
  assert.equal(record.notes, 'Monthly batch log import');
});

test('getBiometricDevices and getBiometricStats return terminal info', async () => {
  const repo = createMemoryAttendanceRepository();
  const service = createAttendanceService(repo);

  const devices = await service.getBiometricDevices();
  assert.ok(devices.length >= 5);
  assert.equal(devices[0].id, 'JCET-BIO-01');
  assert.equal(devices[0].status, 'ONLINE');

  const stats = await service.getBiometricStats();
  assert.ok(typeof stats.todayBiometricCount === 'number');
  assert.ok(typeof stats.activeDevicesCount === 'number');
  assert.ok(Array.isArray(stats.recentPunches));
});

test('terminal sync requires an explicitly configured credential', async () => {
  const env = envSchema.parse({
    NODE_ENV: 'test',
    DATABASE_URL: 'postgresql://localhost/test',
    JWT_ACCESS_SECRET: 'x'.repeat(32),
    CORS_ORIGIN: 'http://localhost:5173',
  });
  assert.equal(env.BIOMETRIC_SYNC_SECRET, undefined);
  const key = randomUUID();
  const auth = createAuthService(
    createMemoryAuthRepository([]).repo,
    env.JWT_ACCESS_SECRET,
  );
  const repo = createMemoryAttendanceRepository();
  const attendance = createAttendanceService(repo);
  const app = express();
  app.use(express.json());
  app.use(
    '/disabled',
    createAttendanceRouter(auth, attendance, env.BIOMETRIC_SYNC_SECRET),
  );
  app.use('/configured', createAttendanceRouter(auth, attendance, key));
  app.use(errorHandler);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const address = server.address();
    assert.ok(address && typeof address === 'object');
    const submit = (mount: string, credential: string) =>
      fetch(`http://127.0.0.1:${address.port}/${mount}/biometric/sync`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-biometric-key': credential,
        },
        body: JSON.stringify({
          deviceId: 'QA',
          punches: [
            {
              employeeCode: 'JCET-CSE-001',
              timestamp: '2026-11-04T09:05:00.000+05:30',
            },
          ],
        }),
      });
    assert.equal((await submit('disabled', key)).status, 401);
    assert.equal((await submit('configured', randomUUID())).status, 401);
    const accepted = await submit('configured', key);
    assert.equal(accepted.status, 200);
    const result = await accepted.json();
    assert.equal(result.data.syncedCount, 1);
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  }
});

test('attendance days and lateness follow campus time (IST), not UTC', async () => {
  const repo = createMemoryAttendanceRepository();
  const service = createAttendanceService(repo);

  await service.syncBiometricPunches({
    deviceId: 'JCET-BIO-IST',
    punches: [
      // 09:10 IST is within the 09:00 + 15 minute grace: PRESENT, on 4 Nov.
      {
        employeeCode: 'JCET-CSE-001',
        timestamp: '2026-11-04T09:10:00.000+05:30',
        punchType: 'AUTO',
      },
      {
        employeeCode: 'JCET-CSE-001',
        timestamp: '2026-11-04T17:00:00.000+05:30',
        punchType: 'AUTO',
      },
      // 00:30 IST on 6 Nov is still 5 Nov in UTC; it belongs to 6 Nov.
      {
        employeeCode: 'JCET-CSE-001',
        timestamp: '2026-11-06T00:30:00.000+05:30',
        punchType: 'AUTO',
      },
    ],
  });

  const nov4 = await repo.findByEmployeeAndDate(
    'emp-1',
    new Date(Date.UTC(2026, 10, 4)),
  );
  assert.equal(nov4?.status, 'PRESENT');
  assert.equal(
    await repo.findByEmployeeAndDate('emp-1', new Date(Date.UTC(2026, 10, 5))),
    null,
  );
  assert.ok(
    await repo.findByEmployeeAndDate('emp-1', new Date(Date.UTC(2026, 10, 6))),
  );
});
