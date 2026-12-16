import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { HttpError } from '../../common/http-error.js';
import { parse } from '../../common/validate.js';
import { requirePermission } from '../../middleware/auth.js';
import type { Access, AuthService } from '../auth/auth.service.js';
import {
  createCommentSchema,
  createTicketSchema,
  listTicketsQuerySchema,
  updateTicketSchema,
} from './helpdesk.schema.js';
import type { HelpdeskService } from './helpdesk.service.js';

const access = (res: Response) => res.locals.access as Access;
const ticketId = (req: Request) => {
  const id = z.uuid().safeParse(req.params.id);
  if (!id.success) {
    throw new HttpError(404, 'NOT_FOUND', 'Helpdesk ticket not found.');
  }
  return id.data;
};

export function createHelpdeskRouter(
  auth: AuthService,
  helpdesk: HelpdeskService,
) {
  const canCreate = requirePermission(auth, 'helpdesk.create');
  const canManage = requirePermission(auth, 'helpdesk.manage');

  async function isHelpdeskManager(userId: string): Promise<boolean> {
    try {
      const perm = await auth.authorize(userId, 'helpdesk.manage');
      return perm.scope === 'all';
    } catch {
      return false;
    }
  }

  return Router()
    .get('/tickets', ...canCreate, async (req, res) => {
      const query = parse(listTicketsQuerySchema, req.query);
      const userAccess = access(res);
      const manager = await isHelpdeskManager(userAccess.userId);
      const result = await helpdesk.list(userAccess, manager, query);
      res.json({ data: result.tickets, summary: result.summary });
    })
    .post('/tickets', ...canCreate, async (req, res) => {
      const input = parse(createTicketSchema, req.body);
      const ticket = await helpdesk.create(access(res), input);
      res.status(201).json({ data: ticket });
    })
    .get('/tickets/:id', ...canCreate, async (req, res) => {
      const userAccess = access(res);
      const manager = await isHelpdeskManager(userAccess.userId);
      const ticket = await helpdesk.get(userAccess, manager, ticketId(req));
      res.json({ data: ticket });
    })
    .patch('/tickets/:id', ...canManage, async (req, res) => {
      const input = parse(updateTicketSchema, req.body);
      const ticket = await helpdesk.update(
        access(res),
        true,
        ticketId(req),
        input,
      );
      res.json({ data: ticket });
    })
    .post('/tickets/:id/comments', ...canCreate, async (req, res) => {
      const input = parse(createCommentSchema, req.body);
      const userAccess = access(res);
      const manager = await isHelpdeskManager(userAccess.userId);
      const comment = await helpdesk.addComment(
        userAccess,
        manager,
        ticketId(req),
        input,
      );
      res.status(201).json({ data: comment });
    });
}
