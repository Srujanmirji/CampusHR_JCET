import { z } from 'zod';
import { apiFetch, type AuthUser } from './session';
import { canReadHome } from './home-api';
import { ownAccess } from './profile-api';

export const publicationTypes = {
  JOURNAL: 'Journal',
  CONFERENCE: 'Conference',
  BOOK_CHAPTER: 'Book chapter',
  PATENT: 'Patent',
} as const;
export type PublicationType = keyof typeof publicationTypes;

const qualificationSchema = z.object({
  id: z.uuid(),
  degree: z.string(),
  specialization: z.string().nullable(),
  institution: z.string(),
  year: z.number().int(),
});
const publicationSchema = z.object({
  id: z.uuid(),
  title: z.string(),
  type: z.enum(['JOURNAL', 'CONFERENCE', 'BOOK_CHAPTER', 'PATENT']),
  venue: z.string(),
  year: z.number().int(),
  url: z.string().nullable(),
});
export type Qualification = z.infer<typeof qualificationSchema>;
export type Publication = z.infer<typeof publicationSchema>;

const NEXT_YEAR = new Date().getFullYear() + 1;
const yearField = z
  .string()
  .trim()
  .regex(/^\d{4}$/, 'Enter a 4-digit year.')
  .transform(Number)
  .refine((year) => year >= 1950 && year <= NEXT_YEAR, 'Enter a real year.');
const required = (label: string, max: number) =>
  z.string().trim().min(2, `Enter the ${label}.`).max(max);

/** Form values are strings; these turn them into what the API accepts. */
export const qualificationForm = z.object({
  degree: required('degree', 120),
  specialization: z.string().trim().max(120),
  institution: required('institution', 200),
  year: yearField,
});
export const publicationForm = z.object({
  title: z.string().trim().min(3, 'Enter the title.').max(300),
  type: z.enum(['JOURNAL', 'CONFERENCE', 'BOOK_CHAPTER', 'PATENT']),
  venue: required('journal, conference or publisher', 200),
  year: yearField,
  url: z
    .string()
    .trim()
    .max(500)
    .refine(
      (value) => value === '' || /^https?:\/\//i.test(value),
      'Links must start with https://',
    ),
});

export const canManageAcademicRecords = (user: AuthUser | null) =>
  canReadHome(user, 'academic_record.manage');

export async function getAcademicRecords(
  user: AuthUser | null,
  token: string | null,
) {
  const id = ownAccess(user, token, 'employee.read');
  const raw = await (await apiFetch(`/academic-records/${id}`)).json();
  return z
    .object({
      data: z.object({
        qualifications: z.array(qualificationSchema),
        publications: z.array(publicationSchema),
      }),
    })
    .parse(raw).data;
}

async function send(path: string, method: 'POST' | 'DELETE', body?: unknown) {
  return apiFetch(path, {
    method,
    ...(body !== undefined && {
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  });
}

export async function addQualification(
  user: AuthUser | null,
  token: string | null,
  form: z.input<typeof qualificationForm>,
) {
  const id = ownAccess(user, token, 'academic_record.manage');
  const value = qualificationForm.parse(form);
  await send(`/academic-records/${id}/qualifications`, 'POST', {
    ...value,
    specialization: value.specialization || null,
  });
}

export async function addPublication(
  user: AuthUser | null,
  token: string | null,
  form: z.input<typeof publicationForm>,
) {
  const id = ownAccess(user, token, 'academic_record.manage');
  const value = publicationForm.parse(form);
  await send(`/academic-records/${id}/publications`, 'POST', {
    ...value,
    url: value.url || null,
  });
}

export async function removeAcademicRecord(
  user: AuthUser | null,
  token: string | null,
  kind: 'qualifications' | 'publications',
  recordId: string,
) {
  const id = ownAccess(user, token, 'academic_record.manage');
  await send(
    `/academic-records/${id}/${kind}/${z.uuid().parse(recordId)}`,
    'DELETE',
  );
}
