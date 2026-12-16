import fs from 'node:fs';
import path from 'node:path';
import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { HttpError } from '../../common/http-error.js';
import { parse } from '../../common/validate.js';
import { requirePermission } from '../../middleware/auth.js';
import type { Access, AuthService } from '../auth/auth.service.js';
import { documentFormat, MAX_DOCUMENT_BYTES } from '../documents/documents.files.js';
import type { DocumentsRepository } from '../documents/documents.repository.js';
import {
  approveSchema,
  balanceQuerySchema,
  leaveApplySchema,
  leaveListSchema,
  leaveTypeInputSchema,
  leaveTypeUpdateSchema,
  rejectSchema,
  rolloverExecuteSchema,
  rolloverQuerySchema,
} from './leave.schema.js';
import type { LeaveService } from './leave.service.js';

const access = (res: Response) => res.locals.access as Access;
const requestId = (req: Request) => {
  const id = z.uuid().safeParse(req.params.id);
  if (!id.success) {
    throw new HttpError(404, 'NOT_FOUND', 'Leave request not found.');
  }
  return id.data;
};
const typeId = (req: Request) => {
  const id = z.coerce.number().int().positive().safeParse(req.params.id);
  if (!id.success)
    throw new HttpError(404, 'NOT_FOUND', 'Leave type not found.');
  return id.data;
};

const LEAVE_ATTACHMENT_PATTERN = /^\/documents\/([0-9a-fA-F-]{36})\/content$/;

// Thin handlers: validation here, rules in the service.
export function createLeaveRouter(
  auth: AuthService,
  leave: LeaveService,
  options?: {
    documentsRepo?: DocumentsRepository;
    documentsDir?: string;
  },
) {
  const canRead = requirePermission(auth, 'leave.read');
  const canApply = requirePermission(auth, 'leave.apply');
  const canCancel = requirePermission(auth, 'leave.cancel');
  const canApprove = requirePermission(auth, 'leave.approve');
  const canManageTypes = requirePermission(auth, 'leave_type.manage');
  const uploadDir =
    options?.documentsDir ??
    path.resolve(process.cwd(), 'uploads', 'documents');
  return Router()
    .get('/types', ...canRead, async (_req, res) => {
      res.json({ data: await leave.types() });
    })
    .post('/types', ...canManageTypes, async (req, res) => {
      const input = parse(leaveTypeInputSchema, req.body);
      res
        .status(201)
        .json({ data: await leave.createType(access(res), input, req.ip) });
    })
    .patch('/types/:id', ...canManageTypes, async (req, res) => {
      const input = parse(leaveTypeUpdateSchema, req.body);
      res.json({
        data: await leave.updateType(access(res), typeId(req), input, req.ip),
      });
    })
    .get('/balances', ...canRead, async (req, res) => {
      const query = parse(balanceQuerySchema, req.query);
      res.json({ data: await leave.balances(access(res), query) });
    })
    .get('/requests', ...canRead, async (req, res) => {
      const query = parse(leaveListSchema, req.query);
      res.json({ data: await leave.list(access(res), query) });
    })
    .post('/requests', ...canApply, async (req, res) => {
      const input = parse(leaveApplySchema, req.body);
      res
        .status(201)
        .json({ data: await leave.apply(access(res), input, req.ip) });
    })
    .get('/requests/:id', ...canRead, async (req, res) => {
      res.json({ data: await leave.get(access(res), requestId(req)) });
    })
    .get('/requests/:id/attachment', ...canRead, async (req, res) => {
      const request = await leave.get(access(res), requestId(req));
      const match = request.attachmentUrl?.match(LEAVE_ATTACHMENT_PATTERN);
      if (!match || !options?.documentsRepo) {
        throw new HttpError(404, 'NOT_FOUND', 'Attachment not available.');
      }
      const doc = await options.documentsRepo.findById(match[1]!);
      if (!doc || doc.employeeId !== request.employee.id) {
        throw new HttpError(404, 'NOT_FOUND', 'Attachment not available.');
      }
      const name = path.basename(doc.fileUrl);
      if (doc.fileUrl !== `/uploads/documents/${name}`) {
        throw new HttpError(404, 'NOT_FOUND', 'Attachment file not found.');
      }
      const filePath = path.join(uploadDir, name);
      if (!fs.existsSync(filePath)) {
        throw new HttpError(404, 'NOT_FOUND', 'Attachment file not found.');
      }
      const stat = await fs.promises.lstat(filePath);
      if (!stat.isFile() || stat.size > MAX_DOCUMENT_BYTES) {
        throw new HttpError(
          400,
          'INVALID_FILE_TYPE',
          'Attachment is unavailable for preview.',
        );
      }
      const format = documentFormat(filePath);
      res.set({
        'Cache-Control': 'private, no-store, max-age=0',
        Pragma: 'no-cache',
        'Content-Type': format.mime,
        'Content-Disposition': `inline; filename="leave-attachment.${format.ext}"`,
        'X-Content-Type-Options': 'nosniff',
      });
      res.sendFile(
        filePath,
        { cacheControl: false, lastModified: false, acceptRanges: false },
        (error) => {
          if (error) {
            if (!res.headersSent) res.status(404).end();
            else res.destroy();
          }
        },
      );
    })
    .patch('/requests/:id/approve', ...canApprove, async (req, res) => {
      const { note } = parse(approveSchema, req.body ?? {});
      res.json({
        data: await leave.decide(
          access(res),
          requestId(req),
          true,
          note,
          req.ip,
        ),
      });
    })
    .patch('/requests/:id/reject', ...canApprove, async (req, res) => {
      const { note } = parse(rejectSchema, req.body ?? {});
      res.json({
        data: await leave.decide(
          access(res),
          requestId(req),
          false,
          note,
          req.ip,
        ),
      });
    })
    .patch('/requests/:id/cancel', ...canCancel, async (req, res) => {
      res.json({
        data: await leave.cancel(access(res), requestId(req), req.ip),
      });
    })
    .get('/rollover/preview', ...canRead, async (req, res) => {
      const query = parse(rolloverQuerySchema, req.query);
      res.json({ data: await leave.previewRollover(access(res), query) });
    })
    .post('/rollover/execute', ...canManageTypes, async (req, res) => {
      const input = parse(rolloverExecuteSchema, req.body);
      res.json({
        data: await leave.executeRollover(access(res), input, req.ip),
      });
    })
    .get('/rollover/export', ...canRead, async (req, res) => {
      const query = parse(rolloverQuerySchema, req.query);
      const csv = await leave.exportRolloverCsv(access(res), query);
      const fromYear = query.year;
      const toYear = query.targetYear ?? fromYear + 1;
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="JCET_Leave_Rollover_${fromYear}_${toYear}.csv"`,
      );
      res.send(csv);
    });
}
