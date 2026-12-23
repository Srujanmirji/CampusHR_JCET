import type { ReactNode } from 'react';
import { showDate } from '@/features/employees/utils/dates';
import type { ExitDetail } from '../api/exits';

const DAYS: Record<string, string> = {
  MON: 'Monday',
  TUE: 'Tuesday',
  WED: 'Wednesday',
  THU: 'Thursday',
  FRI: 'Friday',
  SAT: 'Saturday',
};

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <h4 className="text-sm font-medium">{title}</h4>
      <ul className="mt-1 list-disc pl-5 text-sm text-muted-foreground">
        {children}
      </ul>
    </div>
  );
}

/** What someone else must take over. It never blocks the exit. */
export function ExitHandover({
  handover,
  department,
}: {
  handover: NonNullable<ExitDetail['handover']>;
  department: string;
}) {
  const { classes, examDuties, work, hodOf, isOnlyLeaveApprover } = handover;
  if (
    classes.length + examDuties.length + work.length === 0 &&
    !hodOf &&
    !isOnlyLeaveApprover
  ) {
    return (
      <p className="text-sm text-muted-foreground">
        No classes, later exam duties or open work are in their name.
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      {(hodOf || isOnlyLeaveApprover) && (
        <Group title="HOD duties">
          {hodOf && <li>They are the HOD of {hodOf}. Choose a new HOD.</li>}
          {isOnlyLeaveApprover && (
            <li>
              No one else can approve leave for {department} after they go. Give
              someone else an HOD login.
            </li>
          )}
        </Group>
      )}
      {classes.length > 0 && (
        <Group title={`Classes (${classes.length})`}>
          {classes.map((entry) => (
            <li key={entry.id}>
              {DAYS[entry.day] ?? entry.day}, period {entry.startPeriod}
              {entry.endPeriod > entry.startPeriod &&
                ` to ${entry.endPeriod}`}: {entry.subject.name} (
              {entry.subject.code}), semester {entry.semester}{' '}
              {entry.batch ?? entry.section}
            </li>
          ))}
        </Group>
      )}
      {examDuties.length > 0 && (
        <Group
          title={`Exam duties after the last working day (${examDuties.length})`}
        >
          {examDuties.map((duty) => (
            <li key={duty.id}>
              {showDate(duty.date)},{' '}
              {duty.sessionTime === 'MORNING' ? 'morning' : 'afternoon'}:{' '}
              {duty.session.name}
            </li>
          ))}
        </Group>
      )}
      {work.length > 0 && (
        <Group title={`Open work (${work.length})`}>
          {work.map((item) => (
            <li key={item.id}>
              {item.title}, due {showDate(item.dueDate)}
            </li>
          ))}
        </Group>
      )}
    </div>
  );
}
