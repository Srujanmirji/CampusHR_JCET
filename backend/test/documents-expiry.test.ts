import assert from 'node:assert/strict';
import test from 'node:test';
import {
  checkDocumentExpirations,
  startDocumentExpiryWorker,
} from '../src/modules/documents/documents.expiry.js';
import type { PrismaClient } from '../src/generated/prisma/client.js';
import type { Notifier } from '../src/modules/notifications/notifications.service.js';
import type { NewNotification } from '../src/modules/notifications/notifications.repository.js';

test('checkDocumentExpirations identifies expiring documents and notifies employee and HR', async () => {
  const employeeNotifications: Array<{
    employeeId: string;
    note: NewNotification;
  }> = [];
  const roleNotifications: Array<{ role: string; note: NewNotification }> = [];

  const mockNotifier: Notifier = {
    async notifyEmployee(employeeId, note) {
      employeeNotifications.push({ employeeId, note });
    },
    async notifyRole(role, _dept, note) {
      roleNotifications.push({ role, note });
    },
  };

  const fakeNow = new Date('2026-11-04T12:00:00Z');
  const expiryDate = new Date('2026-11-20T12:00:00Z'); // 16 days ahead

  const mockPrisma = {
    document: {
      async findMany() {
        return [
          {
            id: 'doc-1',
            employeeId: 'emp-101',
            title: 'Teaching Certificate',
            documentType: 'Certificate',
            expiryDate,
            employee: {
              id: 'emp-101',
              firstName: 'Rahul',
              lastName: 'Sharma',
              employeeCode: 'JCET-CSE-001',
              department: { id: 1, name: 'Computer Science', code: 'CSE' },
            },
          },
        ];
      },
    },
    notification: {
      async findFirst() {
        return null; // Not already notified
      },
    },
  } as unknown as PrismaClient;

  const result = await checkDocumentExpirations(
    mockPrisma,
    mockNotifier,
    fakeNow,
  );

  assert.equal(result.checkedCount, 1);
  assert.equal(result.notifiedCount, 1);

  assert.equal(employeeNotifications.length, 1);
  assert.equal(employeeNotifications[0].employeeId, 'emp-101');
  assert.ok(employeeNotifications[0].note.body.includes('expires in 16 days'));
  assert.ok(
    employeeNotifications[0].note.body.includes('Teaching Certificate'),
  );

  assert.equal(roleNotifications.length, 1);
  assert.equal(roleNotifications[0].role, 'HR Admin');
  assert.ok(roleNotifications[0].note.body.includes('Rahul Sharma'));
});

test('checkDocumentExpirations skips already-notified documents within 7 days', async () => {
  const employeeNotifications: Array<{
    employeeId: string;
    note: NewNotification;
  }> = [];
  const mockNotifier: Notifier = {
    async notifyEmployee(employeeId, note) {
      employeeNotifications.push({ employeeId, note });
    },
    async notifyRole() {},
  };

  const fakeNow = new Date('2026-11-04T12:00:00Z');

  const mockPrisma = {
    document: {
      async findMany() {
        return [
          {
            id: 'doc-2',
            employeeId: 'emp-102',
            title: 'Driving License',
            documentType: 'Identity',
            expiryDate: new Date('2026-11-10T12:00:00Z'),
            employee: {
              id: 'emp-102',
              firstName: 'Priya',
              lastName: 'Patil',
              employeeCode: 'JCET-ECE-002',
              department: { id: 2, name: 'Electronics', code: 'ECE' },
            },
          },
        ];
      },
    },
    notification: {
      async findFirst() {
        // Already notified in past 7 days!
        return { id: 'notif-existing' };
      },
    },
  } as unknown as PrismaClient;

  const result = await checkDocumentExpirations(
    mockPrisma,
    mockNotifier,
    fakeNow,
  );

  assert.equal(result.checkedCount, 1);
  assert.equal(result.notifiedCount, 0);
  assert.equal(employeeNotifications.length, 0);
});

test('startDocumentExpiryWorker starts and shuts down cleanly', async () => {
  const mockPrisma = {
    document: {
      async findMany() {
        return [];
      },
    },
    notification: {
      async findFirst() {
        return null;
      },
    },
  } as unknown as PrismaClient;

  const stop = startDocumentExpiryWorker(mockPrisma, undefined, 100000);
  assert.equal(typeof stop, 'function');
  await stop();
});

test('a recent reminder for one certificate does not suppress another with the same title', async () => {
  const reminders: string[] = [];
  const linkForFirst = '/documents?document=doc-1';
  const expiryDate = new Date('2026-11-20T00:00:00Z');
  const prisma = {
    document: {
      async findMany() {
        return ['doc-1', 'doc-2'].map((id) => ({
          id,
          title: 'Certificate',
          documentType: 'Degree',
          employeeId: id,
          expiryDate,
          employee: { firstName: 'Synthetic', lastName: id, employeeCode: id },
        }));
      },
    },
    notification: {
      async findFirst({ where }: { where: { link?: string; body?: unknown } }) {
        return where.link === linkForFirst || where.body ? { id: 'earlier' } : null;
      },
    },
  } as unknown as PrismaClient;
  const notifier: Notifier = {
    async notifyEmployee(id) {
      reminders.push(id);
    },
    async notifyRole() {},
  };
  const result = await checkDocumentExpirations(prisma, notifier, new Date('2026-11-04T00:00:00Z'));
  assert.equal(result.notifiedCount, 1);
  assert.deepEqual(reminders, ['doc-2']);
});

test('two concurrent expiry workers send each reminder only once and failed delivery stays retryable', async () => {
  const sentLinks = new Set<string>();
  const delivered: string[] = [];
  let failOnce = true;

  const prisma = {
    document: {
      async findMany() {
        await new Promise((resolve) => setTimeout(resolve, 15));
        return [
          {
            id: 'doc-shared',
            title: 'Certificate',
            documentType: 'Degree',
            employeeId: 'emp-shared',
            expiryDate: new Date('2026-11-20T00:00:00Z'),
            employee: {
              firstName: 'Asha',
              lastName: 'Rao',
              employeeCode: 'JCET-001',
            },
          },
        ];
      },
    },
    notification: {
      async findFirst({ where }: { where: { link?: string } }) {
        return where.link && sentLinks.has(where.link)
          ? { id: 'sent' }
          : null;
      },
    },
  } as unknown as PrismaClient;

  const notifier: Notifier = {
    async notifyEmployee(employeeId, note) {
      if (failOnce) {
        failOnce = false;
        throw new Error('transient delivery failure');
      }
      delivered.push(employeeId);
      if (note.link) sentLinks.add(note.link);
    },
    async notifyRole() {},
  };

  // First attempt fails transiently and releases the lock
  await assert.rejects(() =>
    checkDocumentExpirations(prisma, notifier, new Date('2026-11-04T00:00:00Z')),
  );
  assert.equal(delivered.length, 0);

  // Two concurrent workers race on the retry — only one acquires the lock and delivers once
  const [first, second] = await Promise.all([
    checkDocumentExpirations(prisma, notifier, new Date('2026-11-04T00:00:00Z')),
    checkDocumentExpirations(prisma, notifier, new Date('2026-11-04T00:00:00Z')),
  ]);

  assert.equal(first.notifiedCount + second.notifiedCount, 1);
  assert.equal(
    Boolean(first.skippedBecauseLocked) !== Boolean(second.skippedBecauseLocked),
    true,
  );
  assert.deepEqual(delivered, ['emp-shared']);
});
