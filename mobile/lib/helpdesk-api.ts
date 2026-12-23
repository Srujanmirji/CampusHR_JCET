import { apiFetch } from './session';

export type HelpdeskCategory =
  'HR' | 'ATTENDANCE' | 'IT' | 'ID_CARD' | 'DOCUMENT' | 'OTHER';

export type HelpdeskPriority = 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';
export type HelpdeskStatus = 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED';

export interface HelpdeskUserSummary {
  id: string;
  email: string;
  employeeId: string | null;
  name: string;
  departmentCode: string | null;
}

export interface HelpdeskComment {
  id: string;
  ticketId: string;
  authorId: string;
  author: HelpdeskUserSummary;
  body: string;
  isInternal: boolean;
  createdAt: string;
}

export interface HelpdeskTicket {
  id: string;
  ticketNumber: string;
  subject: string;
  description: string;
  category: HelpdeskCategory;
  priority: HelpdeskPriority;
  status: HelpdeskStatus;
  createdById: string;
  createdBy: HelpdeskUserSummary;
  assignedToId: string | null;
  assignedTo: HelpdeskUserSummary | null;
  resolutionNote: string | null;
  resolvedAt: string | null;
  closedAt: string | null;
  createdAt: string;
  updatedAt: string;
  commentCount: number;
  comments?: HelpdeskComment[];
}

export const HELPDESK_CATEGORY_LABELS: Record<HelpdeskCategory, string> = {
  HR: 'HR & Policy',
  ATTENDANCE: 'Attendance',
  IT: 'IT & Systems',
  ID_CARD: 'ID Card',
  DOCUMENT: 'Documents',
  OTHER: 'Other',
};

export const HELPDESK_STATUS_LABELS: Record<HelpdeskStatus, string> = {
  OPEN: 'Open',
  IN_PROGRESS: 'In Progress',
  RESOLVED: 'Resolved',
  CLOSED: 'Closed',
};

async function parseJson<T>(res: Response, fallback: string): Promise<T> {
  const body = (await res.json().catch(() => null)) as {
    data?: T;
    message?: string;
    error?: { message?: string };
  } | null;
  if (!res.ok) {
    throw new Error(body?.error?.message ?? body?.message ?? fallback);
  }
  return body?.data as T;
}

export async function listHelpdeskTickets(): Promise<HelpdeskTicket[]> {
  const res = await apiFetch('/helpdesk/tickets');
  return (
    (await parseJson<HelpdeskTicket[]>(res, 'Could not load tickets.')) ?? []
  );
}

export async function getHelpdeskTicket(id: string): Promise<HelpdeskTicket> {
  const res = await apiFetch(`/helpdesk/tickets/${id}`);
  return parseJson<HelpdeskTicket>(res, 'Could not load ticket details.');
}

export async function createHelpdeskTicket(input: {
  subject: string;
  description: string;
  category: HelpdeskCategory;
  priority: HelpdeskPriority;
}): Promise<HelpdeskTicket> {
  const res = await apiFetch('/helpdesk/tickets', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return parseJson<HelpdeskTicket>(res, 'Could not create helpdesk ticket.');
}

export async function addHelpdeskComment(
  ticketId: string,
  body: string,
): Promise<HelpdeskComment> {
  const res = await apiFetch(`/helpdesk/tickets/${ticketId}/comments`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ body }),
  });
  return parseJson<HelpdeskComment>(res, 'Could not post reply.');
}
