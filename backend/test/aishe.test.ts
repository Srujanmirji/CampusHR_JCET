import assert from 'node:assert/strict';
import test from 'node:test';
import {
  aisheRow,
  aisheTeacher,
  AISHE_HEADERS,
  defaultAisheDate,
  hasUnknownLeavingDate,
  type AisheEmployee,
} from '../src/modules/employees/aishe.routes.js';

const day = (date: string) => new Date(`${date}T00:00:00Z`);
const AS_OF = day('2026-12-31');
const LEVELS: Record<string, number> = {
  Principal: 1,
  Professor: 1,
  'Associate Professor': 2,
  'Assistant Professor': 3,
  'Lab Instructor': 5,
};
const designation = (name: string) => ({
  name,
  level: LEVELS[name] ?? 3,
  category:
    name === 'Lab Instructor'
      ? ('NON_TEACHING' as const)
      : ('TEACHING' as const),
});
type Event = AisheEmployee['serviceEvents'][number];
const event = (
  kind: Event['kind'],
  effectiveDate: string,
  post = 'Assistant Professor',
  changes: Partial<Event> = {},
): Event => ({
  kind,
  effectiveDate: day(effectiveDate),
  employmentType: 'PERMANENT',
  department: { name: 'Civil Engineering' },
  designation: designation(post),
  ...changes,
});
const details: NonNullable<AisheEmployee['personalDetails']> = {
  gender: 'FEMALE',
  dateOfBirth: day('1985-09-05'),
  socialCategory: 'OBC',
  religiousCommunity: 'JAIN',
  hasDisability: false,
  teachingSince: day('2010-06-01'),
  highestQualificationLevel: 'PHD',
  teachingEligibility: 'NONE',
  disciplineCategory: 'Engineering & Technology',
  disciplineGroup: 'Civil Engineering',
  nonTeachingYears: 0,
};
const employee = (changes: Partial<AisheEmployee> = {}): AisheEmployee => ({
  id: 'e1',
  employeeCode: 'JCET-CE-001',
  firstName: 'Asha',
  lastName: 'Patil',
  email: 'asha@jcet.test',
  phone: '+91 98450 11221',
  status: 'ACTIVE',
  joiningDate: day('2020-06-01'),
  qualification: 'Ph.D in Structures',
  employmentType: 'PERMANENT',
  department: { name: 'Civil Engineering' },
  designation: designation('Assistant Professor'),
  serviceEvents: [event('JOINED', '2020-06-01')],
  personalDetails: details,
  exits: [],
  ...changes,
});

/** The worksheet row by column name. */
function sheet(changes: Partial<AisheEmployee> = {}, asOf = AS_OF) {
  const teacher = aisheTeacher(employee(changes), asOf);
  assert.ok(teacher, 'listed');
  const cells = aisheRow(teacher);
  return Object.fromEntries(
    AISHE_HEADERS.map((header, i) => [header, cells[i]]),
  );
}
const missing = (changes: Partial<AisheEmployee> = {}, asOf = AS_OF) =>
  aisheTeacher(employee(changes), asOf)!.missing;
const status = (changes: Partial<AisheEmployee>, asOf = AS_OF) => {
  const row = sheet(changes, asOf);
  return [row['Job Status'], row['Date of Job Status Change']];
};

test('the default date is this year’s 31 December from July, otherwise last year’s', () => {
  for (const [today, expected] of [
    ['2026-01-01', '2025-12-31'],
    ['2026-06-30', '2025-12-31'],
    ['2026-07-01', '2026-12-31'],
    ['2026-12-31', '2026-12-31'],
  ] as const) {
    assert.deepEqual(defaultAisheDate(day(today)), day(expected));
  }
});

test('fills every column in the agreed order', () => {
  assert.deepEqual(sheet(), {
    'Employee ID': 'JCET-CE-001',
    'Country Name': 'India',
    Faculty: null,
    Department: 'Civil Engineering',
    'Name of the Employee': 'Asha Patil',
    Email: 'asha@jcet.test',
    Mobile: '9845011221',
    'PAN No. (copy from paper file)': null,
    Gender: 'Female',
    Designation: 'Assistant Professor',
    'Social Category': 'OBC',
    'Date of Birth': '05-Sep-1985',
    PwBD: 'No',
    'Religious Community': 'Jain',
    'Date of Joining Teaching Profession': '01-Jun-2010',
    'Nature of Appointment': 'Regular Teacher',
    'Highest Qualification': 'Ph.D.',
    'Date of Joining': '01-Jun-2020',
    'Broad Discipline Group Category': 'Engineering & Technology',
    'Programme of Highest Qualification': 'Ph.D in Structures',
    'Additional/Eligibility Qualification': 'None',
    'Broad Discipline Group Name': 'Civil Engineering',
    'Years in other than teaching job': '0',
    'Job Status': 'Continue',
    'Date of Job Status Change': null,
  });
  // Zero, "no" and "none" are answers, not gaps.
  assert.deepEqual(missing(), []);
});

test('every option has its AISHE wording', () => {
  const options = {
    gender: {
      column: 'Gender',
      values: { MALE: 'Male', FEMALE: 'Female', TRANSGENDER: 'Transgender' },
    },
    socialCategory: {
      column: 'Social Category',
      values: { GENERAL: 'General', SC: 'SC', ST: 'ST', OBC: 'OBC' },
    },
    religiousCommunity: {
      column: 'Religious Community',
      values: {
        HINDU: 'Hindu',
        MUSLIM: 'Muslim',
        CHRISTIAN: 'Christian',
        SIKH: 'Sikh',
        BUDDHIST: 'Buddhist',
        PARSI: 'Parsi',
        JAIN: 'Jain',
        OTHER: 'Other',
      },
    },
    highestQualificationLevel: {
      column: 'Highest Qualification',
      values: {
        BELOW_UG: 'Below Under Graduate',
        UG: 'Under Graduate',
        PG: 'Post Graduate',
        MPHIL: 'M.Phil.',
        PHD: 'Ph.D.',
        POST_DOCTORATE: 'Post Doctorate',
      },
    },
    teachingEligibility: {
      column: 'Additional/Eligibility Qualification',
      values: {
        NONE: 'None',
        NET: 'NET',
        SLET: 'SLET',
        CERTIFICATE: 'Certificate',
        DIPLOMA: 'Diploma',
        PG_DIPLOMA: 'PG Diploma',
      },
    },
  };
  for (const [field, { column, values }] of Object.entries(options)) {
    for (const [value, wording] of Object.entries(values)) {
      const personalDetails = { ...details, [field]: value };
      assert.equal(sheet({ personalDetails })[column], wording);
    }
  }
  assert.equal(
    sheet({ personalDetails: { ...details, hasDisability: true } }).PwBD,
    'Yes',
  );
  for (const [employmentType, wording] of [
    ['PERMANENT', 'Regular Teacher'],
    ['PROBATIONARY', 'Regular Teacher'],
    ['CONTRACT', 'Contract Teacher'],
    ['VISITING', 'Visiting Teacher'],
  ] as const) {
    assert.equal(
      sheet({
        serviceEvents: [
          event('JOINED', '2020-06-01', undefined, { employmentType }),
        ],
      })['Nature of Appointment'],
      wording,
    );
  }
  for (const name of [
    'Principal',
    'Professor',
    'Associate Professor',
    'Assistant Professor',
  ]) {
    assert.equal(
      sheet({ serviceEvents: [event('JOINED', '2020-06-01', name)] })
        .Designation,
      name,
    );
  }
});

test('gaps stay blank and are named', () => {
  assert.deepEqual(
    missing({ personalDetails: null, phone: null, qualification: ' ' }),
    [
      'Mobile number',
      'Gender',
      'Social category',
      'Date of birth',
      'Person with disability',
      'Religious community',
      'Teaching since',
      'Highest qualification level',
      'Discipline category',
      'Highest qualification',
      'Eligibility qualification',
      'Discipline group',
      'Years in other jobs',
    ],
  );
  // The level is never guessed from the text of the qualification.
  const personalDetails = { ...details, highestQualificationLevel: null };
  assert.equal(sheet({ personalDetails })['Highest Qualification'], null);

  const serviceEvents = [event('JOINED', '2020-06-01', 'Adjunct Professor')];
  assert.equal(sheet({ serviceEvents }).Designation, null);
  assert.deepEqual(missing({ serviceEvents }), [
    'Designation (AISHE has no match for “Adjunct Professor”)',
  ]);
});

test('the post is the one held on the date', () => {
  const serviceEvents = [
    event('JOINED', '2020-06-01', 'Lab Instructor'),
    event('CHANGED', '2024-01-01', 'Assistant Professor'),
    event('CHANGED', '2026-12-31', 'Associate Professor', {
      department: { name: 'Mechanical Engineering' },
      employmentType: 'CONTRACT',
    }),
    event('CHANGED', '2027-01-01', 'Professor'),
  ];
  const row = sheet({ serviceEvents });
  assert.equal(row.Designation, 'Associate Professor');
  assert.equal(row.Department, 'Mechanical Engineering');
  assert.equal(row['Nature of Appointment'], 'Contract Teacher');
  assert.equal(
    sheet({ serviceEvents }, day('2026-12-30')).Designation,
    'Assistant Professor',
  );
  // Not a teacher yet on this date.
  assert.equal(
    aisheTeacher(employee({ serviceEvents }), day('2023-12-31')),
    null,
  );
});

test('a post from before records began is filled in but reported', () => {
  const serviceEvents = [event('OPENING', '2026-12-25')];
  const lastYear = day('2025-12-31');
  assert.deepEqual(missing({ serviceEvents }), []);
  for (const events of [serviceEvents, []]) {
    assert.equal(
      sheet({ serviceEvents: events }, lastYear).Designation,
      'Assistant Professor',
    );
    assert.deepEqual(missing({ serviceEvents: events }, lastYear), [
      'Service history on this date',
    ]);
  }
});

test('joined, promoted or continuing', () => {
  const joined = (date: string) =>
    status({
      joiningDate: day(date),
      serviceEvents: [event('JOINED', date)],
    });
  assert.deepEqual(joined('2026-12-31'), ['Joined', '31-Dec-2026']);
  assert.deepEqual(joined('2026-01-01'), ['Joined', '01-Jan-2026']);
  assert.deepEqual(joined('2025-12-31'), ['Continue', null]);
  assert.equal(
    aisheTeacher(employee({ joiningDate: day('2027-01-01') }), AS_OF),
    null,
  );

  const changed = (
    date: string,
    to: string,
    kind: Event['kind'] = 'CHANGED',
    from = 'Assistant Professor',
  ) =>
    status({
      serviceEvents: [
        event('JOINED', '2020-06-01', from),
        event(kind, date, to),
      ],
    });
  assert.deepEqual(changed('2026-01-01', 'Associate Professor'), [
    'Promoted',
    '01-Jan-2026',
  ]);
  assert.deepEqual(changed('2026-08-01', 'Associate Professor', 'PAST'), [
    'Promoted',
    '01-Aug-2026',
  ]);
  for (const reply of [
    changed('2025-12-31', 'Associate Professor'),
    changed('2027-01-01', 'Associate Professor'),
    changed('2026-08-01', 'Assistant Professor'),
    changed('2026-08-01', 'Assistant Professor', 'CHANGED', 'Professor'),
    // The opening row marks when records began, not a promotion.
    changed('2026-12-25', 'Associate Professor', 'OPENING'),
  ]) {
    assert.deepEqual(reply, ['Continue', null]);
  }
  // Joining wins over a promotion in the same year.
  assert.deepEqual(
    status({
      joiningDate: day('2026-02-01'),
      serviceEvents: [
        event('JOINED', '2026-02-01'),
        event('CHANGED', '2026-08-01', 'Professor'),
      ],
    }),
    ['Joined', '01-Feb-2026'],
  );
});

test('leavers are listed for the 12 months before the date', () => {
  const left = (
    date: string,
    exits: AisheEmployee['exits'] = [],
    joiningDate = '2020-06-01',
  ) =>
    employee({
      status: 'ARCHIVED',
      joiningDate: day(joiningDate),
      serviceEvents: [event('JOINED', joiningDate), event('LEFT', date)],
      exits,
    });
  assert.deepEqual(status(left('2026-12-31')), ['Left', '31-Dec-2026']);
  assert.deepEqual(status(left('2026-01-01')), ['Left', '01-Jan-2026']);
  assert.equal(aisheTeacher(left('2025-12-31'), AS_OF), null);
  // Still in post on the date.
  assert.deepEqual(status(left('2027-01-01')), ['Continue', null]);
  // Joined and left in the same year.
  assert.deepEqual(status(left('2026-09-30', [], '2026-02-01')), [
    'Left',
    '30-Sep-2026',
  ]);
  // Never worked here.
  for (const date of ['2026-02-01', '2026-01-20']) {
    assert.equal(aisheTeacher(left(date, [], '2026-02-01'), AS_OF), null);
  }
  for (const [type, wording] of [
    ['RETIREMENT', 'Retired'],
    ['DEATH', 'Death'],
    ['RESIGNATION', 'Left'],
    ['CONTRACT_END', 'Left'],
    ['TERMINATION', 'Left'],
  ] as const) {
    assert.deepEqual(status(left('2026-05-31', [{ type }])), [
      wording,
      '31-May-2026',
    ]);
  }
});

test('archived teachers without a leaving date are kept apart', () => {
  const archived = employee({ status: 'ARCHIVED' });
  assert.equal(aisheTeacher(archived, AS_OF), null);
  assert.equal(hasUnknownLeavingDate(archived, AS_OF), true);
  assert.equal(hasUnknownLeavingDate(archived, day('2019-12-31')), false);
  for (const other of [
    employee(),
    employee({
      status: 'ARCHIVED',
      serviceEvents: [event('LEFT', '2024-01-01')],
    }),
    employee({
      status: 'ARCHIVED',
      designation: designation('Lab Instructor'),
    }),
  ]) {
    assert.equal(hasUnknownLeavingDate(other, AS_OF), false);
  }
});
