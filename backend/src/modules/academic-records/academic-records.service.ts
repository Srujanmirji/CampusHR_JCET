import { HttpError } from '../../common/http-error.js';
import type { Access } from '../auth/auth.service.js';
import type { AcademicRecordsRepository } from './academic-records.repository.js';
import type {
  PublicationInput,
  QualificationInput,
  TrainingInput,
} from './academic-records.schema.js';

const notFound = () =>
  new HttpError(404, 'NOT_FOUND', 'No such employee or record.');

/**
 * Qualifications, publications and training. Reading follows `employee.read`; changes
 * follow `academic_record.manage` (HR/Super Admin: anyone; others: their own).
 * No approval step.
 */
export function createAcademicRecordsService(repo: AcademicRecordsRepository) {
  /** The employee, if `access` reaches them; otherwise 404 (no existence leak). */
  async function reachable(access: Access, employeeId: string) {
    const employee = await repo.findEmployee(employeeId);
    const allowed =
      employee &&
      (access.scope === 'all' ||
        (access.scope === 'department' &&
          employee.departmentId === access.departmentId) ||
        employee.id === access.employeeId);
    if (!allowed) throw notFound();
    return employee;
  }

  return {
    async list(access: Access, employeeId: string) {
      await reachable(access, employeeId);
      return repo.list(employeeId);
    },
    async addQualification(
      access: Access,
      employeeId: string,
      input: QualificationInput,
    ) {
      await reachable(access, employeeId);
      return repo.addQualification(employeeId, input);
    },
    async addPublication(
      access: Access,
      employeeId: string,
      input: PublicationInput,
    ) {
      await reachable(access, employeeId);
      return repo.addPublication(employeeId, input);
    },
    async addTraining(
      access: Access,
      employeeId: string,
      input: TrainingInput,
    ) {
      await reachable(access, employeeId);
      return repo.addTraining(employeeId, input);
    },
    async removeQualification(access: Access, employeeId: string, id: string) {
      await reachable(access, employeeId);
      if (!(await repo.removeQualification(employeeId, id))) throw notFound();
    },
    async removePublication(access: Access, employeeId: string, id: string) {
      await reachable(access, employeeId);
      if (!(await repo.removePublication(employeeId, id))) throw notFound();
    },
    async removeTraining(access: Access, employeeId: string, id: string) {
      await reachable(access, employeeId);
      if (!(await repo.removeTraining(employeeId, id))) throw notFound();
    },
  };
}

export type AcademicRecordsService = ReturnType<
  typeof createAcademicRecordsService
>;
