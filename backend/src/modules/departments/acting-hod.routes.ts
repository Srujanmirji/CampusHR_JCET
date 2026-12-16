import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { HttpError } from '../../common/http-error.js';
import { parse } from '../../common/validate.js';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { requirePermission } from '../../middleware/auth.js';
import type { Access, AuthService } from '../auth/auth.service.js';
import type { Notifier } from '../notifications/notifications.service.js';

const access = (res: Response) => res.locals.access as Access;
const uuid = (req: Request, name: string) => {
  const id = z.uuid().safeParse(req.params[name]);
  if (!id.success) {
    throw new HttpError(404, 'NOT_FOUND', 'Delegation record not found.');
  }
  return id.data;
};

export const createDelegationSchema = z
  .object({
    departmentId: z.coerce.number().int().positive(),
    actingEmployeeId: z.uuid(),
    startDate: z.iso.date(),
    endDate: z.iso.date(),
    reason: z.string().trim().max(400).optional(),
  })
  .strict()
  .refine((d) => d.startDate <= d.endDate, {
    path: ['endDate'],
    message: 'End date must be on or after start date.',
  });

const delegationInclude = {
  department: { select: { id: true, code: true, name: true } },
  hodEmployee: {
    select: { id: true, employeeCode: true, firstName: true, lastName: true },
  },
  actingEmployee: {
    select: { id: true, employeeCode: true, firstName: true, lastName: true },
  },
} as const;

export function createActingHodRouter(
  auth: AuthService,
  prisma: PrismaClient,
  notifier?: Notifier,
) {
  const canRead = requirePermission(auth, 'department.read');
  const canDelegate = requirePermission(auth, 'substitution.assign');

  return Router()
    .get('/', ...canRead, async (_req, res) => {
      const actor = access(res);
      const where =
        actor.scope === 'all'
          ? {}
          : actor.departmentId
            ? { departmentId: actor.departmentId }
            : {};

      const rows = await prisma.actingHodDelegation.findMany({
        where,
        include: delegationInclude,
        orderBy: [{ status: 'asc' }, { startDate: 'desc' }],
        take: 100,
      });
      res.json({ data: rows });
    })
    .post('/', ...canDelegate, async (req, res) => {
      const actor = access(res);
      const input = parse(createDelegationSchema, req.body);

      if (
        actor.scope === 'department' &&
        actor.departmentId !== input.departmentId
      ) {
        throw new HttpError(
          403,
          'FORBIDDEN',
          'You can only delegate Acting HOD authority for your own department.',
        );
      }

      const [dept, actingEmp] = await Promise.all([
        prisma.department.findUnique({
          where: { id: input.departmentId },
          select: { id: true, code: true, name: true, hodEmployeeId: true },
        }),
        prisma.employee.findUnique({
          where: { id: input.actingEmployeeId },
          select: {
            id: true,
            departmentId: true,
            status: true,
            firstName: true,
            lastName: true,
          },
        }),
      ]);

      if (!dept) {
        throw new HttpError(404, 'NOT_FOUND', 'Department not found.');
      }
      const hodEmployeeId = dept.hodEmployeeId ?? actor.employeeId;
      if (!hodEmployeeId) {
        throw new HttpError(
          400,
          'VALIDATION_ERROR',
          'Assign a department HOD before creating an Acting HOD delegation.',
        );
      }
      if (!actingEmp || actingEmp.status !== 'ACTIVE') {
        throw new HttpError(
          404,
          'NOT_FOUND',
          'Selected Acting HOD employee was not found or is inactive.',
        );
      }
      if (actingEmp.departmentId !== dept.id) {
        throw new HttpError(
          400,
          'VALIDATION_ERROR',
          'Acting HOD must belong to the same department.',
        );
      }
      if (actingEmp.id === hodEmployeeId) {
        throw new HttpError(
          400,
          'VALIDATION_ERROR',
          'Cannot delegate Acting HOD authority to the current HOD.',
        );
      }

      const startDate = new Date(`${input.startDate}T00:00:00.000Z`);
      const endDate = new Date(`${input.endDate}T00:00:00.000Z`);

      const overlap = await prisma.actingHodDelegation.findFirst({
        where: {
          departmentId: dept.id,
          status: 'ACTIVE',
          startDate: { lte: endDate },
          endDate: { gte: startDate },
        },
        select: { id: true },
      });
      if (overlap) {
        throw new HttpError(
          409,
          'CONFLICT',
          'An active Acting HOD delegation already overlaps these dates for this department.',
        );
      }

      const created = await prisma.actingHodDelegation.create({
        data: {
          departmentId: dept.id,
          hodEmployeeId,
          actingEmployeeId: actingEmp.id,
          startDate,
          endDate,
          reason: input.reason ?? null,
          createdById: actor.userId,
        },
        include: delegationInclude,
      });

      await prisma.auditLog
        .create({
          data: {
            actorUserId: actor.userId,
            action: 'acting_hod.create',
            resource: 'ActingHodDelegation',
            resourceId: created.id,
            ip: req.ip ?? null,
            afterJson: {
              departmentId: dept.id,
              actingEmployeeId: actingEmp.id,
              startDate: input.startDate,
              endDate: input.endDate,
            },
          },
        })
        .catch(() => {});

      if (notifier) {
        await Promise.all([
          notifier
            .notifyEmployee(actingEmp.id, {
              kind: 'department.acting_hod_assigned',
              title: `Designated Acting HOD (${dept.code})`,
              body: `You have been designated Acting HOD for ${dept.name} from ${input.startDate} to ${input.endDate}.`,
              link: '/departments',
            })
            .catch(() => {}),
          notifier
            .notifyRole('Principal', null, {
              kind: 'department.acting_hod_assigned',
              title: `Acting HOD Assigned (${dept.code})`,
              body: `${actingEmp.firstName} ${actingEmp.lastName} is Acting HOD for ${dept.name} (${input.startDate} to ${input.endDate}).`,
              link: '/departments',
            })
            .catch(() => {}),
        ]);
      }

      res.status(201).json({ data: created });
    })
    .patch('/:id/revoke', ...canDelegate, async (req, res) => {
      const actor = access(res);
      const id = uuid(req, 'id');

      const existing = await prisma.actingHodDelegation.findUnique({
        where: { id },
        include: delegationInclude,
      });
      if (!existing) {
        throw new HttpError(404, 'NOT_FOUND', 'Delegation record not found.');
      }
      if (
        actor.scope === 'department' &&
        actor.departmentId !== existing.departmentId
      ) {
        throw new HttpError(
          403,
          'FORBIDDEN',
          'You can only revoke delegations in your own department.',
        );
      }
      if (existing.status !== 'ACTIVE') {
        throw new HttpError(
          409,
          'CONFLICT',
          'This delegation is no longer active.',
        );
      }

      const updated = await prisma.actingHodDelegation.update({
        where: { id },
        data: { status: 'REVOKED', revokedAt: new Date() },
        include: delegationInclude,
      });

      await prisma.auditLog
        .create({
          data: {
            actorUserId: actor.userId,
            action: 'acting_hod.revoke',
            resource: 'ActingHodDelegation',
            resourceId: id,
            ip: req.ip ?? null,
          },
        })
        .catch(() => {});

      if (notifier) {
        await notifier
          .notifyEmployee(existing.actingEmployeeId, {
            kind: 'department.acting_hod_revoked',
            title: `Acting HOD Delegation Ended (${existing.department.code})`,
            body: `Your Acting HOD delegation for ${existing.department.name} has been ended.`,
            link: '/departments',
          })
          .catch(() => {});
      }

      res.json({ data: updated });
    });
}
