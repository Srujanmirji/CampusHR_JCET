import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import process from 'node:process';

process.env.EXPO_OS = 'ios';
globalThis.__DEV__ = true;
const platform = { OS: 'ios' };
mock.module('react-native', {
  exports: { Platform: platform, default: { Platform: platform } },
});
mock.module('expo-constants', { exports: { default: {} } });
mock.module('../lib/api-config.ts', {
  exports: { API_BASE_URL: 'https://api.test/api/v1' },
});
mock.module('expo-secure-store', {
  exports: {
    getItemAsync: async () => null,
    setItemAsync: async () => {},
    deleteItemAsync: async () => {},
  },
});

const { subjectsHandled } = await import('../lib/timetable-api.ts');
const { qualificationForm, publicationForm } = await import(
  '../lib/academic-records-api.ts'
);

const entry = (code, name, kind, semester, section) => ({
  subject: { id: 1, code, name, kind },
  semester,
  section,
});

test('subjectsHandled groups timetable slots into one row per subject', () => {
  const rows = subjectsHandled([
    entry('CS501', 'Machine Learning', 'THEORY', 5, 'B'),
    entry('CS501', 'Machine Learning', 'THEORY', 5, 'A'),
    entry('CS501', 'Machine Learning', 'THEORY', 5, 'A'), // a second weekly slot
    entry('CS501', 'Machine Learning', 'THEORY', 3, 'A'),
    entry('CS307L', 'Data Structures Lab', 'LAB', 3, 'A'),
  ]);
  assert.deepEqual(rows, [
    { code: 'CS307L', name: 'Data Structures Lab', kind: 'LAB', classes: 'Sem 3 · A' },
    { code: 'CS501', name: 'Machine Learning', kind: 'THEORY', classes: 'Sem 3 · A; Sem 5 · A, B' },
  ]);
  assert.deepEqual(subjectsHandled([]), []);
});

test('academic record forms turn text into what the API accepts', () => {
  const degree = { degree: 'M.Tech', specialization: '', institution: 'VTU', year: '2018' };
  assert.equal(qualificationForm.parse(degree).year, 2018);
  assert.equal(qualificationForm.safeParse({ ...degree, year: '18' }).success, false);
  assert.equal(qualificationForm.safeParse({ ...degree, institution: ' ' }).success, false);
  const paper = { title: 'A study', type: 'JOURNAL', venue: 'IJERT', year: '2024', url: '' };
  assert.equal(publicationForm.safeParse(paper).success, true);
  assert.equal(publicationForm.safeParse({ ...paper, url: 'javascript:alert(1)' }).success, false);
  assert.equal(publicationForm.safeParse({ ...paper, year: '3024' }).success, false);
});
