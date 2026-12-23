import type { ReactNode } from 'react';
import {
  formatDate,
  TYPED_HEADINGS,
  type Facts,
  type ReviewResult,
  type Scoring,
  type SelfReport,
} from '../api/appraisals';

const ATTENDANCE: Record<string, string> = {
  PRESENT: 'present',
  LATE: 'late',
  HALF_DAY: 'half days',
  ON_DUTY: 'on duty',
  ON_LEAVE: 'on leave',
  ABSENT: 'absent',
};

const Item = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="flex min-w-0 flex-col gap-0.5">
    <dt className="text-sm text-muted-foreground">{label}</dt>
    <dd className="wrap-break-word whitespace-pre-line tabular-nums">
      {children}
    </dd>
  </div>
);
const Titles = ({ titles }: { titles: string[] }) =>
  titles.length === 0 ? (
    'None recorded'
  ) : (
    <ul className="ml-4 list-disc">
      {titles.map((title, index) => (
        <li key={index}>{title}</li>
      ))}
    </ul>
  );

/** What CampusHR already holds for the year. It gives no marks. */
export function AppraisalFacts({
  facts,
  isDraft = false,
}: {
  facts: Facts;
  /** Not submitted yet, so the facts are as of now. */
  isDraft?: boolean;
}) {
  const { theoryHours, labHours, totalHours } = facts.weeklyHours;
  const attendance = Object.entries(facts.attendance)
    .map(([key, count]) => `${count} ${ATTENDANCE[key] ?? key}`)
    .join(', ');
  return (
    <section className="flex flex-col gap-3">
      <div>
        <h3 className="text-base font-medium">From CampusHR records</h3>
        <p className="text-sm text-muted-foreground">
          Up to {formatDate(facts.upTo)}. For information only; it gives no
          marks.
        </p>
      </div>
      <dl className="flex flex-col gap-3">
        <Item
          label={
            isDraft
              ? 'Weekly hours on the current timetable'
              : 'Weekly hours on the timetable when submitted'
          }
        >
          {totalHours} ({theoryHours} theory, {labHours} lab)
        </Item>
        <Item label="Attendance (days)">{attendance || 'None recorded'}</Item>
        <Item label="Exam duties">{facts.examDuties}</Item>
        <Item label="Publications">
          <Titles
            titles={facts.publications.map(
              (paper) => `${paper.title}, ${paper.venue} (${paper.year})`,
            )}
          />
        </Item>
        <Item label="Training">
          <Titles
            titles={facts.trainings.map(
              (course) =>
                `${course.title}, ${course.organiser} (${course.duration} ${course.durationUnit === 'DAYS' ? 'days' : 'hours'})`,
            )}
          />
        </Item>
        <Item label="Completed work assignments">
          <Titles titles={facts.completedWork} />
        </Item>
      </dl>
    </section>
  );
}

/** The teacher's own report, read-only. */
export function SelfReportView({ report }: { report: SelfReport }) {
  return (
    <section className="flex flex-col gap-3">
      <h3 className="text-base font-medium">Self-appraisal</h3>
      <dl className="flex flex-col gap-3">
        {report.courses.map((course, index) => (
          <Item key={index} label={course.subject}>
            {course.classesHeld} of {course.classesPlanned} classes held ·{' '}
            {course.feedback === null
              ? 'no student feedback'
              : `feedback ${course.feedback} out of 5`}
          </Item>
        ))}
        {(['department', 'institute', 'society'] as const).map((heading) => (
          <Item key={heading} label={TYPED_HEADINGS[heading]}>
            {report[heading] || 'Nothing entered'}
          </Item>
        ))}
      </dl>
    </section>
  );
}

/** Marks for the open headings; `extra` adds the confidential rows. */
export function MarksList({
  title,
  result,
  scoring,
  extra,
}: {
  title: string;
  result: ReviewResult;
  scoring: Scoring;
  extra?: ReactNode;
}) {
  const headings = {
    teaching: TYPED_HEADINGS.teaching,
    feedback: 'Student feedback',
    department: TYPED_HEADINGS.department,
    institute: TYPED_HEADINGS.institute,
    society: TYPED_HEADINGS.society,
  };
  return (
    <section className="flex flex-col gap-3">
      <h3 className="text-base font-medium">{title}</h3>
      <dl className="divide-y">
        {(Object.keys(headings) as (keyof typeof headings)[]).map((key) => (
          <MarkRow
            key={key}
            label={headings[key]}
            value={result.marks[key]}
            max={scoring[key]}
          />
        ))}
        <MarkRow label="Total" value={result.total} max={result.outOf} strong />
        {extra}
      </dl>
      {result.note && (
        <p className="wrap-break-word whitespace-pre-line">
          <span className="text-muted-foreground">Comments: </span>
          {result.note}
        </p>
      )}
    </section>
  );
}

export function MarkRow({
  label,
  value,
  max,
  strong = false,
}: {
  label: string;
  value: number;
  max: number;
  strong?: boolean;
}) {
  const weight = strong ? 'font-semibold' : undefined;
  return (
    <div className="flex items-baseline justify-between gap-4 py-2">
      <dt className={weight}>{label}</dt>
      <dd className="whitespace-nowrap tabular-nums">
        <span className={weight}>{value}</span>
        <span className="text-muted-foreground"> / {max}</span>
      </dd>
    </div>
  );
}
