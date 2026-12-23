import { z } from 'zod';
import { optionalText, phoneSchema } from './employee.schema.js';

const choice = <const T extends [string, ...string[]]>(values: T) =>
  z.enum(values).nullable().optional();
const optionalDate = z.iso.date().nullable().optional();

// What people may change on their own record (product/USER_ROLES.md, note 1).
const ownFields = {
  address: optionalText(500),
  emergencyContactName: optionalText(120),
  emergencyContactRelation: optionalText(60),
  emergencyContactPhone: phoneSchema,
  bloodGroup: choice([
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
  orcidId: z
    .string()
    .trim()
    .toUpperCase()
    .regex(
      /^(\d{4}-){3}\d{3}[\dX]$/,
      'Enter the ORCID iD as 0000-0000-0000-0000.',
    )
    .or(z.literal('').transform(() => null))
    .nullable()
    .optional(),
  scopusId: optionalText(30),
};

const hrFields = {
  gender: choice(['MALE', 'FEMALE', 'TRANSGENDER']),
  dateOfBirth: optionalDate,
  socialCategory: choice(['GENERAL', 'SC', 'ST', 'OBC']),
  religiousCommunity: choice([
    'HINDU',
    'MUSLIM',
    'CHRISTIAN',
    'SIKH',
    'BUDDHIST',
    'PARSI',
    'JAIN',
    'OTHER',
  ]),
  hasDisability: z.boolean().nullable().optional(),
  teachingSince: optionalDate,
  highestQualificationLevel: choice([
    'BELOW_UG',
    'UG',
    'PG',
    'MPHIL',
    'PHD',
    'POST_DOCTORATE',
  ]),
  teachingEligibility: choice([
    'NONE',
    'NET',
    'SLET',
    'CERTIFICATE',
    'DIPLOMA',
    'PG_DIPLOMA',
  ]),
  disciplineCategory: optionalText(120),
  disciplineGroup: optionalText(120),
  nonTeachingYears: z
    .number()
    .int()
    .min(0, 'Enter whole years, 0–60.')
    .max(60, 'Enter whole years, 0–60.')
    .nullable()
    .optional(),
  aicteId: optionalText(50),
  vtuId: optionalText(50),
};

/** Every private field. Messages must never repeat the value sent. */
export const personalFieldsSchema = z
  .object({ ...ownFields, ...hrFields })
  .strict();
export type PersonalFields = z.infer<typeof personalFieldsSchema>;

export const isOwnField = (field: string) => field in ownFields;

export const personalUpdateSchema = personalFieldsSchema.extend({
  // The updatedAt of the copy being edited; null when nothing was saved yet.
  updatedAt: z.iso.datetime().nullable(),
});
