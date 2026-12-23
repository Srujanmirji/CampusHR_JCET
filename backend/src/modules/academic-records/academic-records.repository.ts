import { campusDay } from '../../common/campus-time.js';
import type { PrismaClient } from '../../generated/prisma/client.js';
import type {
  PublicationInput,
  QualificationInput,
  TrainingInput,
} from './academic-records.schema.js';

export interface Qualification extends QualificationInput {
  id: string;
  employeeId: string;
}
export interface Publication extends PublicationInput {
  id: string;
  employeeId: string;
}
export interface Training extends TrainingInput {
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
    trainings: Training[];
  }>;
  addQualification(
    employeeId: string,
    input: QualificationInput,
  ): Promise<Qualification>;
  addPublication(
    employeeId: string,
    input: PublicationInput,
  ): Promise<Publication>;
  addTraining(employeeId: string, input: TrainingInput): Promise<Training>;
  /** False when no such record belongs to this employee. */
  removeQualification(employeeId: string, id: string): Promise<boolean>;
  removePublication(employeeId: string, id: string): Promise<boolean>;
  removeTraining(employeeId: string, id: string): Promise<boolean>;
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
const trainingFields = {
  id: true,
  employeeId: true,
  title: true,
  organiser: true,
  mode: true,
  startDate: true,
  endDate: true,
  duration: true,
  durationUnit: true,
  certificateNumber: true,
} as const;

/** Date columns are returned as plain YYYY-MM-DD. */
const withPlainDates = <T extends { startDate: Date; endDate: Date }>(
  row: T,
) => ({
  ...row,
  startDate: row.startDate.toISOString().slice(0, 10),
  endDate: row.endDate.toISOString().slice(0, 10),
});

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
      const [qualifications, publications, trainings] = await Promise.all([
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
        prisma.trainingRecord.findMany({
          where: { employeeId },
          select: trainingFields,
          orderBy: [{ startDate: 'desc' }, { createdAt: 'desc' }],
        }),
      ]);
      return {
        qualifications,
        publications,
        trainings: trainings.map(withPlainDates),
      };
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
    async addTraining(employeeId, input) {
      const row = await prisma.trainingRecord.create({
        data: {
          ...input,
          startDate: campusDay(input.startDate),
          endDate: campusDay(input.endDate),
          employeeId,
        },
        select: trainingFields,
      });
      return withPlainDates(row);
    },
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
    async removeTraining(employeeId, id) {
      const { count } = await prisma.trainingRecord.deleteMany({
        where: { id, employeeId },
      });
      return count > 0;
    },
  };
}
