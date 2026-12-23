import type { PrismaClient } from '../../generated/prisma/client.js';
import type {
  PublicationInput,
  QualificationInput,
} from './academic-records.schema.js';

export interface Qualification extends QualificationInput {
  id: string;
  employeeId: string;
}
export interface Publication extends PublicationInput {
  id: string;
  employeeId: string;
}

export interface AcademicRecordsRepository {
  findEmployee(
    id: string,
  ): Promise<{ id: string; departmentId: number } | null>;
  list(employeeId: string): Promise<{
    qualifications: Qualification[];
    publications: Publication[];
  }>;
  addQualification(
    employeeId: string,
    input: QualificationInput,
  ): Promise<Qualification>;
  addPublication(
    employeeId: string,
    input: PublicationInput,
  ): Promise<Publication>;
  /** False when no such record belongs to this employee. */
  removeQualification(employeeId: string, id: string): Promise<boolean>;
  removePublication(employeeId: string, id: string): Promise<boolean>;
}

const qualificationFields = {
  id: true,
  employeeId: true,
  degree: true,
  specialization: true,
  institution: true,
  year: true,
} as const;
const publicationFields = {
  id: true,
  employeeId: true,
  title: true,
  type: true,
  venue: true,
  year: true,
  url: true,
} as const;

export function createAcademicRecordsRepository(
  prisma: PrismaClient,
): AcademicRecordsRepository {
  return {
    findEmployee: (id) =>
      prisma.employee.findUnique({
        where: { id },
        select: { id: true, departmentId: true },
      }),
    async list(employeeId) {
      const [qualifications, publications] = await Promise.all([
        prisma.employeeQualification.findMany({
          where: { employeeId },
          select: qualificationFields,
          orderBy: [{ year: 'desc' }, { createdAt: 'desc' }],
        }),
        prisma.publication.findMany({
          where: { employeeId },
          select: publicationFields,
          orderBy: [{ year: 'desc' }, { createdAt: 'desc' }],
        }),
      ]);
      return { qualifications, publications };
    },
    addQualification: (employeeId, input) =>
      prisma.employeeQualification.create({
        data: { ...input, employeeId },
        select: qualificationFields,
      }),
    addPublication: (employeeId, input) =>
      prisma.publication.create({
        data: { ...input, employeeId },
        select: publicationFields,
      }),
    async removeQualification(employeeId, id) {
      const { count } = await prisma.employeeQualification.deleteMany({
        where: { id, employeeId },
      });
      return count > 0;
    },
    async removePublication(employeeId, id) {
      const { count } = await prisma.publication.deleteMany({
        where: { id, employeeId },
      });
      return count > 0;
    },
  };
}
