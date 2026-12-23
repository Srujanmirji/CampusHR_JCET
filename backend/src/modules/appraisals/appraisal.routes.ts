import { Router, type Response } from 'express';
import { z } from 'zod';
import { parse } from '../../common/validate.js';
import { requirePermission } from '../../middleware/auth.js';
import type { Access, AuthService } from '../auth/auth.service.js';
import {
  listSchema,
  reviewSchema,
  saveSchema,
  startSchema,
  submitSchema,
} from './appraisal.schema.js';
import type { AppraisalService } from './appraisal.service.js';

const access = (res: Response) => res.locals.access as Access;
const idOf = (req: { params: { id?: string } }) =>
  parse(z.uuid(), req.params.id);

/** Mounted at /api/v1/appraisals */
export function createAppraisalRouter(
  auth: AuthService,
  service: AppraisalService,
) {
  const canRead = requirePermission(auth, 'appraisal.read');
  const canSubmit = requirePermission(auth, 'appraisal.submit');
  const canReview = requirePermission(auth, 'appraisal.review');

  return Router()
    .get('/', ...canRead, async (req, res) => {
      res.json(await service.list(access(res), parse(listSchema, req.query)));
    })
    .post('/', ...canSubmit, async (req, res) => {
      const { academicYearId } = parse(startSchema, req.body);
      const data = await service.start(access(res), academicYearId, req.ip);
      res.status(201).json({ data });
    })
    .get('/:id', ...canRead, async (req, res) => {
      res.json({ data: await service.get(access(res), idOf(req)) });
    })
    .patch('/:id', ...canSubmit, async (req, res) => {
      const input = parse(saveSchema, req.body);
      res.json({ data: await service.save(access(res), idOf(req), input) });
    })
    .delete('/:id', ...canSubmit, async (req, res) => {
      await service.remove(access(res), idOf(req), req.ip);
      res.status(204).end();
    })
    .post('/:id/submit', ...canSubmit, async (req, res) => {
      const { updatedAt } = parse(submitSchema, req.body);
      res.json({
        data: await service.submit(access(res), idOf(req), updatedAt, req.ip),
      });
    })
    .get('/:id/review', ...canReview, async (req, res) => {
      const data = await service.openReview(access(res), idOf(req));
      res.set('Cache-Control', 'no-store').json({ data });
    })
    .post('/:id/review', ...canReview, async (req, res) => {
      const input = parse(reviewSchema, req.body);
      res.json({
        data: await service.review(access(res), idOf(req), input, req.ip),
      });
    });
}
