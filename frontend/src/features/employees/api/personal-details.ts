import { z } from 'zod';
import { apiRequest } from '@/services/api';

const text = z.string().nullable();

const detailsSchema = z.object({
  // Sent back on save; null when nothing is recorded yet.
  updatedAt: text,
  gender: text,
  dateOfBirth: text,
  socialCategory: text,
  religiousCommunity: text,
  hasDisability: z.boolean().nullable(),
  teachingSince: text,
  highestQualificationLevel: text,
  teachingEligibility: text,
  disciplineCategory: text,
  disciplineGroup: text,
  nonTeachingYears: z.number().nullable(),
  aicteId: text,
  vtuId: text,
  orcidId: text,
  scopusId: text,
  address: text,
  emergencyContactName: text,
  emergencyContactRelation: text,
  emergencyContactPhone: text,
  bloodGroup: text,
});
export type PersonalDetails = z.infer<typeof detailsSchema>;
export type PersonalInput = Partial<Omit<PersonalDetails, 'updatedAt'>>;
export type PersonalFieldName = keyof PersonalInput;

export interface PersonalField {
  name: PersonalFieldName;
  label: string;
  /** Can be changed by the person themselves, not only by HR. */
  own?: boolean;
  type?: 'date' | 'tel' | 'address';
  options?: Record<string, string>;
  hint?: string;
}

const same = (values: string[]) =>
  Object.fromEntries(values.map((value) => [value, value]));

/** Every personal detail, in the order it is shown and edited. */
export const PERSONAL_GROUPS: { title: string; fields: PersonalField[] }[] = [
  {
    title: 'Home and emergency contact',
    fields: [
      { name: 'address', label: 'Home address', own: true, type: 'address' },
      {
        name: 'emergencyContactName',
        label: 'Emergency contact name',
        own: true,
      },
      { name: 'emergencyContactRelation', label: 'Relationship', own: true },
      {
        name: 'emergencyContactPhone',
        label: 'Emergency phone',
        own: true,
        type: 'tel',
      },
      {
        name: 'bloodGroup',
        label: 'Blood group',
        own: true,
        options: same([
          'A+',
          'A-',
          'B+',
          'B-',
          'AB+',
          'AB-',
          'O+',
          'O-',
          'Bombay (Oh)',
        ]),
      },
    ],
  },
  {
    title: 'Basic details',
    fields: [
      { name: 'dateOfBirth', label: 'Date of birth', type: 'date' },
      {
        name: 'gender',
        label: 'Gender',
        options: { FEMALE: 'Female', MALE: 'Male', TRANSGENDER: 'Transgender' },
      },
      {
        name: 'socialCategory',
        label: 'Social category',
        options: { GENERAL: 'General', SC: 'SC', ST: 'ST', OBC: 'OBC' },
      },
      {
        name: 'religiousCommunity',
        label: 'Religious community',
        options: {
          HINDU: 'Hindu',
          MUSLIM: 'Muslim',
          CHRISTIAN: 'Christian',
          SIKH: 'Sikh',
          BUDDHIST: 'Buddhist',
          PARSI: 'Parsi',
          JAIN: 'Jain',
          OTHER: 'Other',
        },
      },
      {
        name: 'hasDisability',
        label: 'Person with disability',
        options: { true: 'Yes', false: 'No' },
      },
    ],
  },
  {
    title: 'Teaching background',
    fields: [
      { name: 'teachingSince', label: 'Teaching since', type: 'date' },
      {
        name: 'nonTeachingYears',
        label: 'Years in other jobs',
        hint: 'Years worked outside teaching.',
      },
      {
        name: 'highestQualificationLevel',
        label: 'Highest qualification level',
        options: {
          BELOW_UG: 'Below undergraduate',
          UG: 'Undergraduate',
          PG: 'Postgraduate',
          MPHIL: 'MPhil',
          PHD: 'PhD',
          POST_DOCTORATE: 'Post-doctorate',
        },
      },
      {
        name: 'teachingEligibility',
        label: 'Eligibility qualification',
        options: {
          NONE: 'None',
          NET: 'NET',
          SLET: 'SLET',
          CERTIFICATE: 'Certificate',
          DIPLOMA: 'Diploma',
          PG_DIPLOMA: 'PG diploma',
        },
      },
      { name: 'disciplineCategory', label: 'Discipline category' },
      { name: 'disciplineGroup', label: 'Discipline group' },
    ],
  },
  {
    title: 'ID numbers',
    fields: [
      {
        name: 'orcidId',
        label: 'ORCID iD',
        own: true,
        hint: 'For example 0000-0002-1825-0097.',
      },
      { name: 'scopusId', label: 'Scopus ID', own: true },
      { name: 'aicteId', label: 'AICTE ID' },
      { name: 'vtuId', label: 'VTU ID' },
    ],
  },
];

const path = (employeeId: string) =>
  `/employees/${encodeURIComponent(employeeId)}/personal`;

/** For someone else's record, the server logs every call. */
export async function getPersonalDetails(employeeId: string) {
  return z
    .object({ data: detailsSchema })
    .parse(await apiRequest(path(employeeId))).data;
}

/** Returns the new `updatedAt`; the server never sends the values back. */
export async function updatePersonalDetails(
  employeeId: string,
  input: PersonalInput & Pick<PersonalDetails, 'updatedAt'>,
) {
  return z
    .object({ data: z.object({ updatedAt: z.string() }) })
    .parse(await apiRequest(path(employeeId), { method: 'PATCH', body: input }))
    .data.updatedAt;
}
