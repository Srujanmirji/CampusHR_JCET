# CampusHR: what a college HRMS needs, and what we are missing

Written 23 December 2026. Compared: our code on `feat/onboarding-approval`, `LAUNCH_PLAN.md`, AICTE and AISHE documents, and four other HR systems (Samarth, IISER, MasterSoft, Keka).

## The short answer

CampusHR is strong on **daily work**: attendance, leave, timetable, substitution, exam duty. It is weak on the **permanent staff record**: who the person is, their service history, their appraisal and how they leave.

The three biggest gaps, in order:

1. **Full staff record.** We do not store date of birth, gender, category, PAN, Aadhaar, emergency contact or nominee.
2. **Exit process.** We can only archive someone. There is no resignation, notice period, no-dues or relieving letter.
3. **Appraisal and promotion.** AICTE promotions depend on a yearly score out of 100. We have nothing for it.

**Decided on 23 December 2026: no salary features and no file storage.** Papers are tracked by tick-box and reference number.

None of these gaps blocks a small pilot. The launch steps in the next section do.

## 1. What `LAUNCH_PLAN.md` says

It scores the project 84/100 and about 94% ready. The code is finished; the remaining work is setup, testing and college approval.

**Still to do before launch**

- [ ] Merge PR 44 (designations) and PR 45 (hire approval). Both need a review.
- [ ] Set the Vercel production settings and deploy (Task 8).
- [ ] Add the login rate-limit rule, domain and uptime alert (Task 9).
- [ ] Confirm the Vercel plan. The project is set up for the free Hobby plan, and the plan document says to check whether college use needs Pro (Task 9).
- [ ] Take a database backup and prove it restores (Task 10).
- [ ] Build the Android app and test on real phones, then test iPhone (Tasks 11–12).
- [ ] Connect the eSSL biometric machine and test two punches (Task 13).
- [ ] Create the Super Admin, then the Principal and HOD logins. Until then nobody can approve hires.
- [ ] Enter real data: calendar, leave rules, staff, timetable (Task 14).
- [ ] Get JCET to approve the leave rules. All 12 built-in leave policies are still marked "awaiting approval".
- [ ] Get written approval for the appointment letter, paper documents and password help (Task 15).
- [ ] Pilot with one department for a week.

**Points in the plan that are still open in the code**

- **Error tracking.** There is no Sentry or similar. On Hobby, logs vanish after 30–60 minutes.
- **Leaving staff.** The plan asks for a warning when archived staff still have classes, tasks or acting-HOD duty. This does not exist.
- **Push notifications** are off on the current hosting.

## 2. A to Z checklist

**Have** = working. **Part** = some of it. **No** = missing.
Priority: **1** = build first, **2** = next, **3** = later, **–** = nothing to build now.

| Area                             | What a college needs                                   | Ours | What is missing                                                       | Priority |
| -------------------------------- | ------------------------------------------------------ | :--: | --------------------------------------------------------------------- | :------: |
| Accreditation (NAAC/NBA)         | Faculty, cadre, PhD and research data                  | Part | Student–faculty ratio, cadre ratio, retention, training, projects     |    2     |
| AISHE return                     | Yearly teacher form                                    |  No  | Most personal fields, and the export                                  |    1     |
| Announcements                    | Circulars with read receipts                           | Have |                                                                       |    –     |
| Appraisal                        | Yearly self-appraisal, HOD and Principal review, score |  No  | All of it                                                             |    2     |
| Assets                           | Laptop, keys, ID card issue and return                 |  No  | All of it; start with the exit checklist                              |    3     |
| Attendance                       | Biometric, corrections, late, half-day                 | Have | One timing for all staff; no shifts for security, hostel or lab staff |    3     |
| Audit trail                      | Who changed what                                       | Have |                                                                       |    –     |
| Calendar                         | Semesters, holidays                                    | Have |                                                                       |    –     |
| Claims                           | Travel, conference and exam-duty claims                |  No  | All of it                                                             |    3     |
| Contracts and probation          | Reminders for confirmation and contract end            | Part | Probation length is on the offer only; no reminders                   |    1     |
| Disciplinary                     | Memos and actions, private                             |  No  | All of it                                                             |    3     |
| Documents                        | Certificates, expiry, verification                     |  No  | Left out by decision; papers stay with the HR office                  |    –     |
| Employee record                  | Full personal and job details                          | Part | See section 3                                                         |    1     |
| Exam duty                        | Allotment and swaps                                    | Have |                                                                       |    –     |
| Exit                             | Resignation, handover, no-dues, letters                |  No  | All of it; only "archive" exists                                      |    1     |
| Grievance and Internal Committee | Confidential complaints                                |  No  | Helpdesk is not confidential enough for this                          |    2     |
| Helpdesk                         | Tickets                                                | Have |                                                                       |    –     |
| Hiring                           | Vacancy, applications, interview, offer                | Part | Starts at the offer; no vacancy, applicants or interview scores       |    3     |
| Joining                          | Approval, checklist, letter, login                     | Have | Ready in PR 45, not merged. Checklist is tick-boxes, no files         |    –     |
| Leave                            | Rules, balances, approval, carry-over                  | Part | Maternity, paternity, compensatory off, encashment                    |    1     |
| Letters                          | Service, experience, relieving, NOC                    | Part | Only the appointment letter                                           |    1     |
| Mobile                           | Android app, iPhone web app                            | Have | Real-phone testing                                                    |    –     |
| On-duty                          | External exams, conferences                            | Have |                                                                       |    –     |
| Payroll                          | Salary sheet, PF, ESI, TDS, payslips                   |  No  | Left out by decision; stays with the accounts office                  |    –     |
| Privacy                          | Notice, access log, retention, breach steps            | Part | Audit log exists; the rest does not                                   |    1     |
| Promotion history                | Designation and department changes                     |  No  | A change replaces the old value; only the audit log keeps it          |    1     |
| Qualifications                   | Degrees                                                | Have |                                                                       |    –     |
| Reports                          | Attendance, leave, workload, continuity                | Have |                                                                       |    –     |
| Research                         | Papers, patents                                        | Part | Projects, consultancy, books, PhD guidance, citations                 |    2     |
| Security                         | Roles, limits on access                                | Part | No two-step sign-in for HR and Super Admin                            |    2     |
| Substitution                     | Class cover, swaps                                     | Have | Not found in the other systems we read                                |    –     |
| Timetable                        | Clash checks                                           | Have |                                                                       |    –     |
| Training (FDP)                   | Courses, hours, certificates                           |  No  | On-duty records the absence, not the training                         |    2     |
| Workload                         | Hours by designation                                   | Part | Our limits differ from AICTE's; see section 5                         |    1     |

## 3. Staff record: fields to add

AISHE asks for a form for **every teacher**. Checked against it:

| AISHE field                                          |                    Ours                    |
| ---------------------------------------------------- | :----------------------------------------: |
| Name, designation, joining date, email, mobile       |                    Have                    |
| Nature of appointment, highest qualification         | Part: ours need mapping to AISHE's options |
| Gender, date of birth, Aadhaar                       |                     No                     |
| Social category, religious community, disability     |                     No                     |
| Date of joining the teaching profession              |                     No                     |
| Selection mode (direct, CAS, promotion)              |                     No                     |
| NET/SLET or other eligibility                        |                     No                     |
| Subject group                                        |                     No                     |
| Years in non-teaching work                           |        Part: only total experience         |
| Status change (left, retired, promoted) and its date |                     No                     |

This comes from the older AISHE instructions we could read. Check the current form on the portal before building.

Also add: PAN, address, emergency contact, nominee, blood group, AICTE faculty ID, VTU ID, ORCID/Scopus ID.

**Keep it private.** The roles document already limits Aadhaar and PAN to HR, Super Admin and the person. The permission exists but no screen uses it yet. Encrypt these fields, show only the last four digits, and log each view.

## 4. Salary and file storage: not in CampusHR

Both are left out by decision. The accounts office keeps salary records, and the HR office keeps certificates and medical proofs on paper. AICTE can ask for salary statements, so those must still be available from accounts.

## 5. What the rules ask for

| Rule                                                                                                | Source                                                               | Ours                                                     |
| --------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- | -------------------------------------------------------- |
| Biometric attendance for regular faculty                                                            | AICTE handbook 6.14(j)                                               | Have; machine still to connect                           |
| Aadhaar/PAN linking for faculty where applicable                                                    | AICTE handbook 6.14(i)                                               | No                                                       |
| One teacher per 20 students in UG engineering, in the ratio 1 Professor : 2 Associate : 6 Assistant | AICTE handbook Annexure 5                                            | No; we hold no student numbers                           |
| Grievance system and Internal Committee                                                             | AICTE handbook 6.14(k), 6.48                                         | No                                                       |
| Faculty profiles on the college website: date of birth, experience, papers, projects, patents       | AICTE handbook 18.8                                                  | Part; no export                                          |
| Weekly teaching hours: Assistant 18, Associate 14, Professor 12, Principal 6, HOD 2 fewer           | AICTE 2019, from a college's summary                                 | Ours: 14–18, 12–16, 10–14. No limit for Principal or HOD |
| Yearly score out of 100, used for promotion                                                         | AICTE 2019, from a college's summary                                 | No                                                       |
| Internal Committee where there are 10 or more staff                                                 | POSH Act, from legal commentary                                      | A college duty; we could support it                      |
| Data protection: notice, security, one-year logs, breach report in 72 hours                         | DPDP Rules, from legal commentary; main duties start around May 2027 | Part                                                     |
| Final pay within two working days of leaving                                                        | Labour Codes, from legal commentary                                  | No exit process                                          |

The AICTE yearly score uses: teaching 25, student feedback 25, department work 20, institute work 10, confidential report 10, society 10. That summary's own total page splits the points differently, so confirm against the regulation.

We already hold useful inputs: timetable, attendance, publications and work assignments. Student feedback is the missing one.

## 6. What to build, in order

**Step 0. Launch.** Finish section 1. Do not add features first.

**Step 1. The staff record**

1. Personal and ID fields, with privacy protection.
2. Service history: every change of designation, department and employment type, with dates.
3. Exit: resignation, HOD and Principal approval, no-dues checklist, handover of classes and tasks, relieving and experience letters.
4. Leave types: maternity, paternity, compensatory off.
5. Reminders: probation ending, contract ending, retirement.
6. AISHE export.
7. Workload limits agreed with the Principal.

**Step 2. Accreditation and appraisal**

1. Training (FDP) and wider research records.
2. Yearly appraisal, then a promotion eligibility check built on it.
3. Student numbers per department, for the ratio reports.
4. Confidential grievance channel.
5. Two-step sign-in for HR and Super Admin.

**Step 3. Useful later**

Vacancies and interviews, claims, assets, shifts, disciplinary records, WhatsApp or SMS alerts.

**Do not build:** student ERP, fees, payroll, file storage, GPS tracking, an AI assistant. They are outside HR, or cost more than they return.

## 7. Ask the college first

1. What are JCET's written service rules (leave, probation, notice, retirement age)?
2. Will the college pay for a paid hosting plan?
3. Does JCET follow AICTE promotion rules, or its own?
4. Which form does JCET use for yearly appraisal today?
5. Who may see Aadhaar, PAN and category data?
6. Who sits on the Internal Committee and grievance committee?

## 8. How sure this is

- **Read directly:** our code, the launch plan, the AICTE handbook 2024–27 and AISHE teacher form instructions.
- **Second-hand:** AICTE 2019 promotion and workload rules (a principal's slide deck), DPDP, POSH and the Labour Codes (law-firm, training and tax articles). Get these checked before relying on them.
- **Not confirmed:** NBA's exact marks. Its site blocked us and other sources disagree. The current NAAC data format for affiliated colleges was not found either.
- **Other products:** taken from their own web pages, not from using them.

## Sources

- [AICTE Approval Process Handbook 2024–27](https://aicte.gov.in/sites/default/files/APH%20Final.pdf)
- [AICTE 2019 promotion rules, IARE summary](https://iare.ac.in/sites/default/files/Establishment/AICTE%207th%20Pay%20Scales,%20Qualifications%20and%20Promotions,%202019.pdf)
- [AISHE Teacher Information Form](https://cdnbbsr.s3waas.gov.in/s392049debbe566ca5782a3045cf300a3c/uploads/2024/02/202402131283253879.pdf)
- [NBA Tier II report format 2025](https://www.nbaind.org/files/2-SAR-UG-EG-T2-14-1-2025_Format_20250115122255.pdf) (search extract only)
- [Samarth admin guide](https://samarth.edu.in/admin-capability-guide/)
- [IISER Bhopal HRMS](https://portal.iiserb.ac.in/demo/updated_HRMS_points.html)
- [MasterSoft HRMS](https://www.iitms.co.in/higher-education-erp/human-resource-management-system/)
- [Keka for education](https://www.keka.com/industry/education-industry)
- [DPDP Rules analysis, Taxmann](https://www.taxmann.com/post/blog/analysis-indias-dpdp-act-and-rules/)
- [Labour Codes highlights, Bar and Bench](https://www.barandbench.com/view-point/labour-codes-key-highlights)
- [Karnataka POSH enforcement, eLearnPOSH](https://elearnposh.com/karnataka-posh-crackdown-2026-critical-gaps-to-fix/)
