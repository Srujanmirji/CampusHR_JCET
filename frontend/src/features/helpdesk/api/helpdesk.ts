import { z } from 'zod';
import { apiRequest } from '@/services/api';

export const HELPDESK_CATEGORY_LABEL = {
  HR: 'HR & Policy',
  ATTENDANCE: 'Attendance',
  IT: 'IT & Systems',
  ID_CARD: 'ID Card',
  DOCUMENT: 'Documents',
  OTHER: 'Other',
} as const;

export const HELPDESK_PRIORITY_LABEL = {
  LOW: 'Low',
  NORMAL: 'Normal',
  HIGH: 'High',
  URGENT: 'Urgent',
} as const;

export const HELPDESK_STATUS_LABEL = {
  OPEN: 'Open',
  IN_PROGRESS: 'In Progress',
  RESOLVED: 'Resolved',
  CLOSED: 'Closed',
} as const;

export type HelpdeskCategory = keyof typeof HELPDESK_CATEGORY_LABEL;
export type HelpdeskPriority = keyof typeof HELPDESK_PRIORITY_LABEL;
export type HelpdeskStatus = keyof typeof HELPDESK_STATUS_LABEL;

const userSummarySchema = z.object({
  id: z.string(),
  email: z.string(),
  employeeId: z.string().nullable(),
  name: z.string(),
  departmentCode: z.string().nullable(),
});

export const helpdeskCommentSchema = z.object({
  id: z.string(),
  ticketId: z.string(),
  authorId: z.string(),
  author: userSummarySchema,
  body: z.string(),
  isInternal: z.boolean(),
  createdAt: z.string(),
});

export const helpdeskTicketSchema = z.object({
  id: z.string(),
  ticketNumber: z.string(),
  subject: z.string(),
  description: z.string(),
  category: z.enum(['HR', 'ATTENDANCE', 'IT', 'ID_CARD', 'DOCUMENT', 'OTHER']),
  priority: z.enum(['LOW', 'NORMAL', 'HIGH', 'URGENT']),
  status: z.enum(['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED']),
  createdById: z.string(),
  createdBy: userSummarySchema,
  assignedToId: z.string().nullable(),
  assignedTo: userSummarySchema.nullable(),
  resolutionNote: z.string().nullable(),
  resolvedAt: z.string().nullable(),
  closedAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
  commentCount: z.number(),
  comments: z.array(helpdeskCommentSchema).optional(),
});

const summarySchema = z.object({
  open: z.number(),
  inProgress: z.number(),
  resolved: z.number(),
  closed: z.number(),
  total: z.number(),
});

export type HelpdeskTicket = z.infer<typeof helpdeskTicketSchema>;
export type HelpdeskComment = z.infer<typeof helpdeskCommentSchema>;
export type HelpdeskSummary = z.infer<typeof summarySchema>;

export async function listHelpdeskTickets(filters: {
  status?: HelpdeskStatus;
  category?: HelpdeskCategory;
  search?: string;
  mineOnly?: boolean;
}) {
  const params = new URLSearchParams();
  if (filters.status) params.set('status', filters.status);
  if (filters.category) params.set('category', filters.category);
  if (filters.search?.trim()) params.set('search', filters.search.trim());
  if (filters.mineOnly) params.set('mineOnly', 'true');
  const qs = params.toString();
  const raw = await apiRequest(`/helpdesk/tickets${qs ? `?${qs}` : ''}`);
  return z
    .object({
      data: z.array(helpdeskTicketSchema),
      summary: summarySchema,
    })
    .parse(raw);
}

export async function getHelpdeskTicket(id: string) {
  const raw = await apiRequest(`/helpdesk/tickets/${id}`);
  return z.object({ data: helpdeskTicketSchema }).parse(raw).data;
}

export async function createHelpdeskTicket(input: {
  subject: string;
  description: string;
  category: HelpdeskCategory;
  priority: HelpdeskPriority;
}) {
  const raw = await apiRequest('/helpdesk/tickets', {
    method: 'POST',
    body: input,
  });
  return z.object({ data: helpdeskTicketSchema }).parse(raw).data;
}

export async function updateHelpdeskTicket(
  id: string,
  input: {
    status?: HelpdeskStatus;
    priority?: HelpdeskPriority;
    assignedToId?: string | null;
    resolutionNote?: string | null;
  },
) {
  const raw = await apiRequest(`/helpdesk/tickets/${id}`, {
    method: 'PATCH',
    body: input,
  });
  return z.object({ data: helpdeskTicketSchema }).parse(raw).data;
}

export async function addHelpdeskComment(
  ticketId: string,
  input: { body: string; isInternal?: boolean },
) {
  const raw = await apiRequest(`/helpdesk/tickets/${ticketId}/comments`, {
    method: 'POST',
    body: input,
  });
  return z.object({ data: helpdeskCommentSchema }).parse(raw).data;
}
