import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { HttpError } from '../../common/http-error.js';
import { parse } from '../../common/validate.js';
import { requireAuth, requirePermission } from '../../middleware/auth.js';
import type { Access, AuthService } from '../auth/auth.service.js';
import { exitNotFound } from './exits.repository.js';
import {
  exitCancelSchema,
  exitClearanceSchema,
  exitDecisionSchema,
  exitListSchema,
  exitRecordSchema,
  exitResignSchema,
  exitSectionSchema,
  exitUpdateSchema,
} from './exits.schema.js';
import type { ExitGrants, ExitService } from './exits.service.js';

const access = (res: Response) => res.locals.access as Access;
const idParam = (req: Request) => {
  const id = z.uuid().safeParse(req.params.id);
  if (!id.success) throw exitNotFound();
  return id.data;
};

export function createExitRouter(auth: AuthService, exits: ExitService) {
  const canRead = requirePermission(auth, 'exit.read');
  const canRequest = requirePermission(auth, 'exit.request');
  const canManage = requirePermission(auth, 'exit.manage');
  const canClear = requirePermission(auth, 'exit.clear');
  const canApprove = requirePermission(auth, 'exit.approve');

  async function grant(userId: string, permission: string) {
    try {
      return await auth.authorize(userId, permission);
    } catch (error) {
      // Not having it is an answer here; an ended session is still an error.
      if (error instanceof HttpError && error.status === 403) return null;
      throw error;
    }
  }
  async function grantsOf(res: Response): Promise<ExitGrants> {
    const { userId } = res.locals.auth as { userId: string };
    const [request, manage, clear, approve] = await Promise.all([
      grant(userId, 'exit.request'),
      grant(userId, 'exit.manage'),
      grant(userId, 'exit.clear'),
      grant(userId, 'exit.approve'),
    ]);
    return { request, manage, clear, approve };
  }

  return Router()
    .use((_req, res, next) => {
      res.set('Cache-Control', 'no-store');
      next();
    })
    .get('/', ...canRead, async (req, res) => {
      res.json(await exits.list(access(res), parse(exitListSchema, req.query)));
    })
    .post('/', ...canRequest, async (req, res) => {
      const input = parse(exitResignSchema, req.body);
      res
        .status(201)
        .json({ data: await exits.resign(access(res), input, req.ip) });
    })
    .post('/record', ...canManage, async (req, res) => {
      const input = parse(exitRecordSchema, req.body);
      res
        .status(201)
        .json({ data: await exits.record(access(res), input, req.ip) });
    })
    .get('/:id', ...canRead, async (req, res) => {
      res.json({
        data: await exits.get(access(res), await grantsOf(res), idParam(req)),
      });
    })
    .patch('/:id', ...canManage, async (req, res) => {
      const input = parse(exitUpdateSchema, req.body);
      await exits.edit(access(res), idParam(req), input, req.ip);
      res.status(204).end();
    })
    .post('/:id/decision', ...canApprove, async (req, res) => {
      const input = parse(exitDecisionSchema, req.body);
      await exits.decide(access(res), idParam(req), input, req.ip);
      res.status(204).end();
    })
    .post('/:id/withdraw', requireAuth(auth), async (req, res) => {
      await exits.withdraw(await grantsOf(res), idParam(req), req.ip);
      res.status(204).end();
    })
    .post('/:id/cancel', ...canApprove, async (req, res) => {
      const { note } = parse(exitCancelSchema, req.body);
      await exits.cancel(access(res), idParam(req), note, req.ip);
      res.status(204).end();
    })
    .put('/:id/clearances/:section', ...canClear, async (req, res) => {
      const section = exitSectionSchema.safeParse(req.params.section);
      if (!section.success) throw exitNotFound();
      const input = parse(exitClearanceSchema, req.body);
      await exits.clear(access(res), idParam(req), section.data, input, req.ip);
      res.status(204).end();
    })
    .post('/:id/complete', ...canManage, async (req, res) => {
      await exits.complete(access(res), idParam(req), req.ip);
      res.status(204).end();
    });
}
