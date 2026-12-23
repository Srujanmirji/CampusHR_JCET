import { z } from 'zod';
import { apiRequest } from '@/services/api';

export const EXIT_TYPES = {
  RESIGNATION: 'Resignation',
  RETIREMENT: 'Retirement',
  CONTRACT_END: 'End of contract',
  TERMINATION: 'Termination',
  DEATH: 'Death',
} as const;
export type ExitType = keyof typeof EXIT_TYPES;

export const EXIT_SECTIONS = {
  DEPARTMENT: 'Department',
  LIBRARY: 'Library',
  LABORATORY: 'Laboratory',
  IT: 'IT',
  ACCOUNTS: 'Accounts',
  HR_OFFICE: 'HR office',
} as const;
export type ExitSection = keyof typeof EXIT_SECTIONS;

export const APPROVERS = {
  HOD_OR_PRINCIPAL: 'HOD or Principal',
  PRINCIPAL: 'Principal',
  SUPER_ADMIN: 'Super Admin',
} as const;

const sectionSchema = z.enum([
  'DEPARTMENT',
  'LIBRARY',
  'LABORATORY',
  'IT',
  'ACCOUNTS',
  'HR_OFFICE',
]);

const exitSchema = z.object({
  id: z.string(),
  type: z.enum([
    'RESIGNATION',
    'RETIREMENT',
    'CONTRACT_END',
    'TERMINATION',
    'DEATH',
  ]),
  status: z.enum(['PENDING', 'APPROVED', 'REJECTED', 'WITHDRAWN', 'COMPLETED']),
  isCancelled: z.boolean(),
  noticeDate: z.string(),
  lastWorkingDay: z.string(),
  approver: z.enum(['HOD_OR_PRINCIPAL', 'PRINCIPAL', 'SUPER_ADMIN']),
  clearedSections: z.number(),
  totalSections: z.number(),
  employee: z.object({
    id: z.string(),
    employeeCode: z.string(),
    firstName: z.string(),
    lastName: z.string(),
    department: z.object({ code: z.string(), name: z.string() }),
    designation: z.string(),
  }),
});
export type Exit = z.infer<typeof exitSchema>;

const clearanceSchema = z.object({
  section: sectionSchema,
  clearedAt: z.string().nullable(),
  clearedByName: z.string().nullable(),
  note: z.string().nullable(),
});
export type ExitClearance = z.infer<typeof clearanceSchema>;

const handoverSchema = z.object({
  classes: z.array(
    z.object({
      id: z.string(),
      day: z.string(),
      startPeriod: z.number(),
      endPeriod: z.number(),
      semester: z.number(),
      section: z.string(),
      batch: z.string().nullable(),
      subject: z.object({ code: z.string(), name: z.string() }),
    }),
  ),
  examDuties: z.array(
    z.object({
      id: z.string(),
      date: z.string(),
      sessionTime: z.enum(['MORNING', 'AFTERNOON']),
      session: z.object({ name: z.string() }),
    }),
  ),
  work: z.array(
    z.object({ id: z.string(), title: z.string(), dueDate: z.string() }),
  ),
  hodOf: z.string().nullable(),
  isOnlyLeaveApprover: z.boolean(),
});
export type ExitHandover = z.infer<typeof handoverSchema>;

const lettersSchema = z.object({
  refNo: z.string(),
  issueDate: z.string(),
  institution: z.object({
    name: z.string(),
    address: z.string(),
    affiliation: z.string(),
    authorizedSignatory: z.string(),
  }),
  items: z.array(
    z.object({
      kind: z.enum(['RELIEVING', 'EXPERIENCE']),
      title: z.string(),
      paragraphs: z.array(z.string()),
    }),
  ),
});
export type ExitLetters = z.infer<typeof lettersSchema>;

const exitDetailSchema = exitSchema.extend({
  updatedAt: z.string(),
  joiningDate: z.string(),
  noticePeriodMonths: z.number().nullable(),
  notice: z.object({ endsOn: z.string(), shortByDays: z.number() }).nullable(),
  raisedByLeaver: z.boolean(),
  canSeeReason: z.boolean(),
  reason: z.string().nullable(),
  decisionNote: z.string().nullable(),
  decidedAt: z.string().nullable(),
  decidedBy: z.string().nullable(),
  clearances: z.array(clearanceSchema),
  handover: handoverSchema.nullable(),
  letters: lettersSchema.nullable(),
  isLoginStillOn: z.boolean(),
  actions: z.object({
    edit: z.boolean(),
    decide: z.boolean(),
    cancel: z.boolean(),
    withdraw: z.boolean(),
    clearSections: z.array(sectionSchema),
    complete: z.boolean(),
    completeNeedsSuperAdmin: z.boolean(),
  }),
});
export type ExitDetail = z.infer<typeof exitDetailSchema>;

const listSchema = z.object({
  data: z.array(exitSchema),
  meta: z.object({
    page: z.number(),
    pageSize: z.number(),
    total: z.number(),
  }),
});
const createdSchema = z.object({ data: z.object({ id: z.string() }) });

export interface ExitFilters {
  view: 'open' | 'closed';
  page: number;
  pageSize: number;
}

export async function listExits({ view, page, pageSize }: ExitFilters) {
  return listSchema.parse(
    await apiRequest(`/exits?view=${view}&page=${page}&pageSize=${pageSize}`),
  );
}

export async function getExit(id: string) {
  return z
    .object({ data: exitDetailSchema })
    .parse(await apiRequest(`/exits/${encodeURIComponent(id)}`)).data;
}

export async function submitResignation(body: {
  lastWorkingDay: string;
  reason: string;
}) {
  return createdSchema.parse(
    await apiRequest('/exits', { method: 'POST', body }),
  ).data.id;
}

export async function recordExit(body: {
  employeeId: string;
  type: ExitType;
  reason: string;
  noticeDate: string;
  lastWorkingDay: string;
  noticePeriodMonths?: number;
}) {
  return createdSchema.parse(
    await apiRequest('/exits/record', { method: 'POST', body }),
  ).data.id;
}

export const updateExit = (
  id: string,
  body: {
    updatedAt: string;
    noticeDate: string;
    lastWorkingDay: string;
    noticePeriodMonths: number | null;
  },
) => apiRequest(`/exits/${id}`, { method: 'PATCH', body });

export const decideExit = (
  id: string,
  body: {
    decision: 'APPROVED' | 'REJECTED';
    updatedAt: string;
    note: string | null;
  },
) => apiRequest(`/exits/${id}/decision`, { method: 'POST', body });

export const withdrawExit = (id: string) =>
  apiRequest(`/exits/${id}/withdraw`, { method: 'POST' });

export const cancelExit = (id: string, note: string) =>
  apiRequest(`/exits/${id}/cancel`, { method: 'POST', body: { note } });

export const completeExit = (id: string) =>
  apiRequest(`/exits/${id}/complete`, { method: 'POST' });

export const setExitClearance = (
  id: string,
  section: ExitSection,
  body:
    | { cleared: true; clearedByName: string; note: string | null }
    | { cleared: false; note: null },
) => apiRequest(`/exits/${id}/clearances/${section}`, { method: 'PUT', body });
