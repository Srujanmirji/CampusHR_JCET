// Synthetic records for the loopback verification API; never a production store.
import { homeUser, employeeId } from './home-fixtures.mjs';
export const profilePermissions = ['employee.read.own', 'employee.update.own'];
export function createProfilePreview() {
  let employee = {
    id: employeeId,
    employeeCode: 'JCET-CSE-001',
    firstName: 'Dr. Ramesh',
    lastName: 'K',
    email: homeUser.email,
    phone: '+91 98765 43210',
    department: { id: 1, code: 'CSE', name: 'Computer Science' },
    designation: { id: 1, name: 'Associate Professor', category: 'TEACHING' },
    employmentType: 'PERMANENT',
    joiningDate: new Date('2020-06-01T00:00:00Z'),
    qualification: 'M.Tech',
    specialization: 'Computer Science',
    experienceYears: 6,
    status: 'ACTIVE',
    headOf: { id: 1 },
  };
  const employeeRepo = {
    async findOne(where) {
      const matches = (condition) =>
        Object.entries(condition).every(([key, value]) =>
          key === 'AND' ? value.every(matches) : employee[key] === value,
        );
      return matches(where) ? globalThis.structuredClone(employee) : null;
    },
    async findConflict() {
      return null;
    },
    async update(_before, input) {
      employee = { ...employee, ...input };
      return globalThis.structuredClone(employee);
    },
  };
  return { employeeRepo };
}
