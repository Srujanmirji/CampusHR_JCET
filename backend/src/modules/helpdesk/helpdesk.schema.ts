import { z } from 'zod';

export const HELPDESK_CATEGORIES = [
  'HR',
  'ATTENDANCE',
  'IT',
  'ID_CARD',
  'DOCUMENT',
  'OTHER',
] as const;

export const HELPDESK_PRIORITIES = ['LOW', 'NORMAL', 'HIGH', 'URGENT'] as const;

export const HELPDESK_STATUSES = [
  'OPEN',
  'IN_PROGRESS',
  'RESOLVED',
  'CLOSED',
] as const;

export type HelpdeskCategory = (typeof HELPDESK_CATEGORIES)[number];
export type HelpdeskPriority = (typeof HELPDESK_PRIORITIES)[number];
export type HelpdeskStatus = (typeof HELPDESK_STATUSES)[number];

export const createTicketSchema = z
  .object({
    subject: z
      .string()
      .trim()
      .min(3, 'Subject must be at least 3 characters.')
      .max(160, 'Subject must be 160 characters or fewer.'),
    description: z
      .string()
      .trim()
      .min(10, 'Please describe the issue in at least 10 characters.')
      .max(2000, 'Description must be 2000 characters or fewer.'),
    category: z.enum(HELPDESK_CATEGORIES).default('HR'),
    priority: z.enum(HELPDESK_PRIORITIES).default('NORMAL'),
  })
  .strict();

export const updateTicketSchema = z
  .object({
    status: z.enum(HELPDESK_STATUSES).optional(),
    priority: z.enum(HELPDESK_PRIORITIES).optional(),
    assignedToId: z.uuid().nullable().optional(),
    resolutionNote: z.string().trim().max(2000).nullable().optional(),
  })
  .strict()
  .refine(
    (data) =>
      data.status !== undefined ||
      data.priority !== undefined ||
      data.assignedToId !== undefined ||
      data.resolutionNote !== undefined,
    { message: 'Provide at least one field to update.' },
  );

export const createCommentSchema = z
  .object({
    body: z
      .string()
      .trim()
      .min(1, 'Comment cannot be empty.')
      .max(2000, 'Comment must be 2000 characters or fewer.'),
    isInternal: z.boolean().default(false),
  })
  .strict();

export const listTicketsQuerySchema = z.object({
  status: z.enum(HELPDESK_STATUSES).optional(),
  category: z.enum(HELPDESK_CATEGORIES).optional(),
  priority: z.enum(HELPDESK_PRIORITIES).optional(),
  search: z.string().trim().max(120).optional(),
  mineOnly: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
});

export type CreateTicketInput = z.infer<typeof createTicketSchema>;
export type UpdateTicketInput = z.infer<typeof updateTicketSchema>;
export type CreateCommentInput = z.infer<typeof createCommentSchema>;
export type ListTicketsQuery = z.infer<typeof listTicketsQuerySchema>;
