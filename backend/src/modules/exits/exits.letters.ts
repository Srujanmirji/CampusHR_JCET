import { campusDay } from '../../common/campus-time.js';
import { show } from '../employees/service-history.js';
import { INSTITUTION } from '../onboarding/onboarding.service.js';
import type { ExitRecord } from './exits.repository.js';

/**
 * The letters for a completed exit. They never state why the person left or
 * an opinion on their conduct.
 */
export function exitLetters(exit: ExitRecord) {
  const { employee, letterRefNo, completedAt } = exit;
  if (exit.status !== 'COMPLETED' || !letterRefNo || !completedAt) return null;
  const person = `${employee.firstName} ${employee.lastName} (Employee ID ${employee.employeeCode})`;
  const post = `${employee.designation.name}, ${employee.department.name}`;
  const lastDay = show(exit.lastWorkingDay);
  return {
    refNo: letterRefNo,
    issueDate: show(campusDay(completedAt)),
    institution: INSTITUTION,
    items: [
      ...(exit.type === 'DEATH'
        ? []
        : [
            {
              kind: 'RELIEVING' as const,
              title: 'Relieving letter',
              paragraphs: [
                `This is to state that ${person}, ${post}, has been relieved from the services of ${INSTITUTION.name} at the close of working hours on ${lastDay}.`,
              ],
            },
          ]),
      {
        kind: 'EXPERIENCE' as const,
        title: 'Experience letter',
        paragraphs: [
          `This is to certify that ${person} worked at ${INSTITUTION.name} from ${show(employee.joiningDate)} to ${lastDay}.`,
          `The last post held was ${post}.`,
        ],
      },
    ],
  };
}
