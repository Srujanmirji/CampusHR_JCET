import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import type { Access } from '../src/modules/auth/auth.service.js';
import type {
  AcademicRecordsRepository,
  Publication,
  Qualification,
} from '../src/modules/academic-records/academic-records.repository.js';
import {
  publicationSchema,
  qualificationSchema,
} from '../src/modules/academic-records/academic-records.schema.js';
import { createAcademicRecordsService } from '../src/modules/academic-records/academic-records.service.js';

const CSE_FACULTY = randomUUID();
const ECE_FACULTY = randomUUID();
const employees = new Map<string, { id: string; departmentId: number }>([
  [CSE_FACULTY, { id: CSE_FACULTY, departmentId: 1 }],
  [ECE_FACULTY, { id: ECE_FACULTY, departmentId: 2 }],
]);

function memoryRepo(): AcademicRecordsRepository {
  const qualifications: Qualification[] = [];
  const publications: Publication[] = [];
  return {
    findEmployee: async (id) => employees.get(id) ?? null,
    list: async (employeeId) => ({
      qualifications: qualifications.filter((q) => q.employeeId === employeeId),
      publications: publications.filter((p) => p.employeeId === employeeId),
    }),
    async addQualification(employeeId, input) {
      const row = { ...input, id: randomUUID(), employeeId };
      qualifications.push(row);
      return row;
    },
    async addPublication(employeeId, input) {
      const row = { ...input, id: randomUUID(), employeeId };
      publications.push(row);
      return row;
    },
    async removeQualification(employeeId, id) {
      const i = qualifications.findIndex(
        (q) => q.id === id && q.employeeId === employeeId,
      );
      if (i < 0) return false;
      qualifications.splice(i, 1);
      return true;
    },
    async removePublication(employeeId, id) {
      const i = publications.findIndex(
        (p) => p.id === id && p.employeeId === employeeId,
      );
      if (i < 0) return false;
      publications.splice(i, 1);
      return true;
    },
  };
}

const as = (
  scope: Access['scope'],
  employeeId: string | null,
  departmentId: number | null,
): Access => ({
  scope,
  userId: randomUUID(),
  employeeId,
  departmentId,
});
const faculty = as('own', CSE_FACULTY, 1);
const cseHod = as('department', randomUUID(), 1);
const hr = as('all', null, null);
const mtech = {
  degree: 'M.Tech',
  specialization: 'Machine Learning',
  institution: 'VTU',
  year: 2018,
};
const paper = {
  title: 'Attendance anomaly detection',
  type: 'JOURNAL' as const,
  venue: 'IJERT',
  year: 2024,
  url: null,
};
const isNotFound = (error: unknown) =>
  (error as { status?: number }).status === 404;

test('staff manage their own records; HR can manage anyone without approval', async () => {
  const service = createAcademicRecordsService(memoryRepo());
  const own = await service.addQualification(faculty, CSE_FACULTY, mtech);
  await service.addPublication(hr, ECE_FACULTY, paper);

  assert.deepEqual((await service.list(faculty, CSE_FACULTY)).qualifications, [
    own,
  ]);
  assert.equal((await service.list(hr, ECE_FACULTY)).publications.length, 1);

  await service.removeQualification(faculty, CSE_FACULTY, own.id);
  assert.equal(
    (await service.list(faculty, CSE_FACULTY)).qualifications.length,
    0,
  );
});

test("staff cannot see or change someone else's records", async () => {
  const service = createAcademicRecordsService(memoryRepo());
  const theirs = await service.addPublication(hr, ECE_FACULTY, paper);
  await assert.rejects(service.list(faculty, ECE_FACULTY), isNotFound);
  await assert.rejects(
    service.addQualification(faculty, ECE_FACULTY, mtech),
    isNotFound,
  );
  // Deleting through your own id still cannot reach another person's record.
  await assert.rejects(
    service.removePublication(faculty, CSE_FACULTY, theirs.id),
    isNotFound,
  );
  await assert.rejects(service.list(hr, randomUUID()), isNotFound);
});

test('an HOD can read records in their own department only', async () => {
  const service = createAcademicRecordsService(memoryRepo());
  await service.list(cseHod, CSE_FACULTY);
  await assert.rejects(service.list(cseHod, ECE_FACULTY), isNotFound);
});

test('input is validated: years, required fields and links', () => {
  assert.equal(
    qualificationSchema.safeParse({
      ...mtech,
      year: new Date().getUTCFullYear() + 2,
    }).success,
    false,
  );
  assert.equal(
    qualificationSchema.safeParse({ ...mtech, institution: ' ' }).success,
    false,
  );
  assert.equal(
    qualificationSchema.parse({ ...mtech, specialization: '' }).specialization,
    null,
  );
  assert.equal(
    publicationSchema.safeParse({ ...paper, url: 'javascript:alert(1)' })
      .success,
    false,
  );
  assert.equal(
    publicationSchema.safeParse({ ...paper, type: 'BLOG' }).success,
    false,
  );
  assert.equal(
    publicationSchema.parse({ ...paper, url: 'https://doi.org/10.1/x' }).url,
    'https://doi.org/10.1/x',
  );
});
