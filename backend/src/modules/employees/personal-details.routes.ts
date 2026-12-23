import { Router } from 'express';
import { HttpError } from '../../common/http-error.js';
import { parse } from '../../common/validate.js';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { requirePermission } from '../../middleware/auth.js';
import type { Access, AuthService } from '../auth/auth.service.js';
import { idParam } from './employee.controller.js';
import { employeeScope } from './employee.service.js';
import { createPersonalDetailsRepository } from './personal-details.repository.js';
import { isOwnField, personalUpdateSchema } from './personal-details.schema.js';

/** Mounted at /employees/:id/personal. */
export function createPersonalDetailsRouter(
  auth: AuthService,
  prisma: PrismaClient,
) {
  const repo = createPersonalDetailsRepository(prisma);

  /** 404 unless every given permission reaches this employee. */
  async function assertVisible(id: string, ...accesses: Access[]) {
    const scopes = accesses.map(employeeScope);
    const found =
      !scopes.includes(null) &&
      (await repo.findEmployee({
        AND: [{ id }, ...scopes.map((scope) => scope!)],
      }));
    if (!found) throw new HttpError(404, 'NOT_FOUND', 'Employee not found.');
  }

  return Router({ mergeParams: true })
    .use((_req, res, next) => {
      res.set('Cache-Control', 'no-store');
      next();
    })
    .use(...requirePermission(auth, 'employee.read_sensitive'))
    .get('/', async (req, res) => {
      const access = res.locals.access as Access;
      const id = idParam(req);
      await assertVisible(id, access);
      res.json({
        data: await repo.view(id, {
          actorUserId: access.userId,
          ip: req.ip,
          isOwn: id === access.employeeId,
        }),
      });
    })
    .patch('/', async (req, res) => {
      const access = res.locals.access as Access;
      const editing = await auth.authorize(access.userId, 'employee.update');
      const id = idParam(req);
      await assertVisible(id, access, editing);
      const { updatedAt, ...fields } = parse(personalUpdateSchema, req.body);
      const names = Object.keys(fields);
      if (names.length === 0) {
        throw new HttpError(
          400,
          'VALIDATION_ERROR',
          'There is nothing to change.',
        );
      }
      const isHr = access.scope === 'all' && editing.scope === 'all';
      if (!isHr && !names.every(isOwnField)) {
        throw new HttpError(
          403,
          'FORBIDDEN',
          'Only HR can change these details. You can change your address, emergency contact, blood group, ORCID iD and Scopus ID.',
        );
      }
      res.json({
        data: await repo.save(id, updatedAt, fields, {
          actorUserId: access.userId,
          ip: req.ip,
          isHr,
        }),
      });
    });
}
