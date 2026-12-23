import { Router } from 'express';
import { z } from 'zod';
import { parse } from '../../common/validate.js';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { requirePermission } from '../../middleware/auth.js';
import type { AuthService } from '../auth/auth.service.js';

const auditQuerySchema = z.object({
  resource: z.string().trim().max(80).optional(),
  action: z.string().trim().max(80).optional(),
  search: z.string().trim().max(120).optional(),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  format: z.enum(['json', 'csv']).default('json'),
});

function escapeCsvCell(val: string | null | undefined): string {
  if (!val) return '';
  const safe = /^[\s]*[=+\-@\t\r\n]/.test(val) ? `'${val}` : val;
  return /[,"\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function createAuditLogsRouter(auth: AuthService, prisma: PrismaClient) {
  const canRead = requirePermission(auth, 'audit_log.read');

  return Router().get('/', ...canRead, async (req, res) => {
    const query = parse(auditQuerySchema, req.query);
    const dateFilter: { gte?: Date; lte?: Date } = {};
    if (query.from) dateFilter.gte = new Date(`${query.from}T00:00:00.000Z`);
    if (query.to) dateFilter.lte = new Date(`${query.to}T23:59:59.999Z`);

    const where = {
      ...(query.resource
        ? { resource: { equals: query.resource, mode: 'insensitive' as const } }
        : {}),
      ...(query.action
        ? { action: { contains: query.action, mode: 'insensitive' as const } }
        : {}),
      ...(Object.keys(dateFilter).length ? { createdAt: dateFilter } : {}),
      ...(query.search
        ? {
            OR: [
              {
                action: {
                  contains: query.search,
                  mode: 'insensitive' as const,
                },
              },
              {
                resource: {
                  contains: query.search,
                  mode: 'insensitive' as const,
                },
              },
              {
                resourceId: {
                  contains: query.search,
                  mode: 'insensitive' as const,
                },
              },
            ],
          }
        : {}),
    };

    const take = query.format === 'csv' ? 500 : query.limit;
    const skip = query.format === 'csv' ? 0 : (query.page - 1) * query.limit;

    const [rows, total, distinctResources] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      }),
      prisma.auditLog.count({ where }),
      prisma.auditLog.findMany({
        distinct: ['resource'],
        select: { resource: true },
        orderBy: { resource: 'asc' },
      }),
    ]);

    const actorIds = [
      ...new Set(rows.map((r) => r.actorUserId).filter(Boolean) as string[]),
    ];
    const actors =
      actorIds.length > 0
        ? await prisma.user.findMany({
            where: { id: { in: actorIds } },
            select: {
              id: true,
              email: true,
              employee: { select: { firstName: true, lastName: true } },
            },
          })
        : [];
    const actorMap = new Map(
      actors.map((u) => [
        u.id,
        {
          email: u.email,
          name: u.employee
            ? `${u.employee.firstName} ${u.employee.lastName}`.trim()
            : u.email,
        },
      ]),
    );

    const data = rows.map((r) => {
      const actor = r.actorUserId ? actorMap.get(r.actorUserId) : null;
      return {
        id: r.id,
        actorUserId: r.actorUserId,
        actorName: actor?.name ?? (r.actorUserId ? 'Unknown User' : 'System'),
        actorEmail: actor?.email ?? null,
        action: r.action,
        resource: r.resource,
        resourceId: r.resourceId,
        beforeJson: r.beforeJson,
        afterJson: r.afterJson,
        ip: r.ip,
        createdAt: r.createdAt,
      };
    });

    if (query.format === 'csv') {
      const headers = [
        'Timestamp (UTC)',
        'Actor',
        'Actor Email',
        'Action',
        'Resource',
        'Resource ID',
        'IP Address',
      ];
      const csvRows = data.map((row) =>
        [
          row.createdAt.toISOString(),
          row.actorName,
          row.actorEmail ?? '',
          row.action,
          row.resource,
          row.resourceId,
          row.ip ?? '',
        ]
          .map(escapeCsvCell)
          .join(','),
      );
      const csv = [headers.join(','), ...csvRows].join('\r\n');
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="campushr-audit-logs.csv"',
      );
      res.send(csv);
      return;
    }

    res.json({
      data,
      meta: {
        total,
        page: query.page,
        limit: query.limit,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
        resources: distinctResources.map((r) => r.resource),
      },
    });
  });
}
