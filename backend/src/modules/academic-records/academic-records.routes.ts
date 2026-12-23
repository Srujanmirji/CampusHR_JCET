import { Router, type Response } from 'express';
import { z } from 'zod';
import { parse } from '../../common/validate.js';
import { requirePermission } from '../../middleware/auth.js';
import type { Access, AuthService } from '../auth/auth.service.js';
import {
  publicationSchema,
  qualificationSchema,
  trainingSchema,
} from './academic-records.schema.js';
import type { AcademicRecordsService } from './academic-records.service.js';

const access = (res: Response) => res.locals.access as Access;
const uuid = z.string().uuid();

/** Mounted at /api/v1/academic-records/:employeeId */
export function createAcademicRecordsRouter(
  auth: AuthService,
  service: AcademicRecordsService,
) {
  const canRead = requirePermission(auth, 'employee.read');
  const canManage = requirePermission(auth, 'academic_record.manage');
  const employeeId = (req: { params: { employeeId?: string } }) =>
    parse(uuid, req.params.employeeId);

  return Router()
    .get('/:employeeId', ...canRead, async (req, res) => {
      res.json({ data: await service.list(access(res), employeeId(req)) });
    })
    .post('/:employeeId/qualifications', ...canManage, async (req, res) => {
      const input = parse(qualificationSchema, req.body);
      const created = await service.addQualification(
        access(res),
        employeeId(req),
        input,
      );
      res.status(201).json({ data: created });
    })
    .delete(
      '/:employeeId/qualifications/:id',
      ...canManage,
      async (req, res) => {
        await service.removeQualification(
          access(res),
          employeeId(req),
          parse(uuid, req.params.id),
        );
        res.status(204).end();
      },
    )
    .post('/:employeeId/publications', ...canManage, async (req, res) => {
      const input = parse(publicationSchema, req.body);
      const created = await service.addPublication(
        access(res),
        employeeId(req),
        input,
      );
      res.status(201).json({ data: created });
    })
    .delete('/:employeeId/publications/:id', ...canManage, async (req, res) => {
      await service.removePublication(
        access(res),
        employeeId(req),
        parse(uuid, req.params.id),
      );
      res.status(204).end();
    })
    .post('/:employeeId/trainings', ...canManage, async (req, res) => {
      const input = parse(trainingSchema, req.body);
      const created = await service.addTraining(
        access(res),
        employeeId(req),
        input,
      );
      res.status(201).json({ data: created });
    })
    .delete('/:employeeId/trainings/:id', ...canManage, async (req, res) => {
      await service.removeTraining(
        access(res),
        employeeId(req),
        parse(uuid, req.params.id),
      );
      res.status(204).end();
    });
}
