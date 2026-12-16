import { Router, type Response } from 'express';
import { parse } from '../../common/validate.js';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { requireAuth, requirePermission } from '../../middleware/auth.js';
import type { Access, AuthService } from '../auth/auth.service.js';
import {
  DEFAULT_INSTITUTION_SETTINGS,
  institutionSettingsSchema,
  type InstitutionSettings,
} from './settings.schema.js';

const access = (res: Response) => res.locals.access as Access;

export function createSettingsRouter(auth: AuthService, prisma: PrismaClient) {
  const canManage = requirePermission(auth, 'settings.manage');

  return Router()
    .get('/', requireAuth(auth), async (_req, res) => {
      const row = await prisma.institutionConfig.findUnique({
        where: { id: 'default' },
      });
      const parsed = row
        ? institutionSettingsSchema.safeParse(row.settings)
        : null;
      const data: InstitutionSettings =
        parsed && parsed.success ? parsed.data : DEFAULT_INSTITUTION_SETTINGS;
      res.json({
        data,
        updatedAt: row?.updatedAt ?? null,
      });
    })
    .patch('/', ...canManage, async (req, res) => {
      const input = parse(institutionSettingsSchema, req.body);
      const actor = access(res);

      const saved = await prisma.institutionConfig.upsert({
        where: { id: 'default' },
        create: {
          id: 'default',
          settings: input,
          updatedById: actor.userId,
        },
        update: {
          settings: input,
          updatedById: actor.userId,
        },
      });

      await prisma.auditLog
        .create({
          data: {
            actorUserId: actor.userId,
            action: 'settings.update',
            resource: 'InstitutionConfig',
            resourceId: 'default',
            ip: req.ip ?? null,
            afterJson: {
              collegeName: input.general.collegeName,
              academicYear: input.general.academicYear,
            },
          },
        })
        .catch(() => {});

      res.json({
        data: input,
        updatedAt: saved.updatedAt,
      });
    });
}
