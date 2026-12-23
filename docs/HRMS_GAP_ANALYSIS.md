# CampusHR: what a college HRMS needs, and what we are missing

Written 23 December 2026, and updated the same day after the staff records work on `feat/staff-lifecycle`. **Built** means the code is finished on that branch; it is not live until it is deployed. Compared: our code, `LAUNCH_PLAN.md`, AICTE and AISHE documents, and four other HR systems (Samarth, IISER, MasterSoft, Keka).

## The short answer

CampusHR is strong on **daily work**: attendance, leave, timetable, substitution, exam duty. The first version of this report found three big gaps in the **permanent staff record**. All three now have a working answer:

1. **Full staff record.** Built: private personal details, service history, reminders and the AISHE worksheet.
2. **Exit process.** Built: resignation, approval, no-dues, handover list, and relieving and experience letters.
3. **Appraisal.** Built: yearly self-appraisal with HOD and Principal review. JCET must confirm the form and marks. There is no promotion check.

**Decided on 23 December 2026: no salary features and no file storage.** Papers are tracked by tick-box and reference number. PAN, Aadhaar and nominee details are not stored either.

What is left is mostly setup, testing and college decisions. Read [Before you deploy](../deploy/PRODUCTION_RUNBOOK.md#before-you-deploy-staff-records-release) first; it also lists the open questions.

## 1. What `LAUNCH_PLAN.md` says

It scores the project 84/100 and about 94% ready. That was before the staff records work. The remaining work is setup, testing and college approval.

**Still to do before launch**

- [x] Merge PR 44 (designations), PR 45 (hire approval) and PR 46 (2027 leave policies).
- [ ] Review, merge and deploy the staff records work.
- [ ] Set the Vercel production settings and deploy (Task 8).
- [ ] Add the login rate-limit rule, domain and uptime alert (Task 9).
- [ ] Confirm the Vercel plan. The project is set up for the free Hobby plan, and the plan document says to check whether college use needs Pro (Task 9).
- [ ] Take a database backup and prove it restores (Task 10).
- [ ] Build the Android app and test on real phones, then test iPhone (Tasks 11–12).
- [ ] Connect the eSSL biometric machine and test two punches (Task 13).
- [ ] Create the Super Admin, then the Principal and HOD logins. Until then nobody can approve hires.
- [ ] Enter real data: calendar, leave rules, staff, timetable (Task 14).
- [ ] Get JCET to approve the leave rules. The built-in leave policies are still marked "awaiting approval". Compensatory off, maternity and paternity leave cannot be used until JCET approves a policy for them.
- [ ] Get written approval for the appointment letter, paper documents and password help (Task 15).
- [ ] Pilot with one department for a week.

**Points in the plan that are still open in the code**

- **Error tracking.** There is no Sentry or similar. On Hobby, logs vanish after 30–60 minutes.
- **Leaving staff.** Built, except for one part: the exit page lists classes, later exam duties, open work and the HOD post, but not acting-HOD duty.
- **Push notifications** are off on the current hosting.

## 2. A to Z checklist

**Have** = working. **Part** = some of it. **No** = missing.
Priority: **1** = build first, **2** = next, **3** = later, **–** = nothing to build now.

| Area                             | What a college needs                                   | Ours | What is missing                                                                                     | Priority |
| -------------------------------- | ------------------------------------------------------ | :--: | --------------------------------------------------------------------------------------------------- | :------: |
| Accreditation (NAAC/NBA)         | Faculty, cadre, PhD and research data                  | Part | Student–faculty ratio, cadre ratio, retention, projects                                             |    2     |
| AISHE return                     | Yearly teacher form                                    | Part | **Built:** teacher worksheet with CSV. Check the columns on the live portal; PAN stays on paper     |    1     |
| Announcements                    | Circulars with read receipts                           | Have |                                                                                                     |    –     |
| Appraisal                        | Yearly self-appraisal, HOD and Principal review, score | Part | **Built:** self-appraisal, HOD and Principal review. JCET must confirm the form and marks           |    2     |
| Assets                           | Laptop, keys, ID card issue and return                 |  No  | All of it; start with the exit checklist                                                            |    3     |
| Attendance                       | Biometric, corrections, late, half-day                 | Have | One timing for all staff; no shifts for security, hostel or lab staff                               |    3     |
| Audit trail                      | Who changed what                                       | Have |                                                                                                     |    –     |
| Calendar                         | Semesters, holidays                                    | Have |                                                                                                     |    –     |
| Claims                           | Travel, conference and exam-duty claims                |  No  | All of it                                                                                           |    3     |
| Contracts and probation          | Reminders for confirmation and contract end            | Have | **Built:** reminders to HR. HR must enter the dates for existing staff                              |    –     |
| Disciplinary                     | Memos and actions, private                             |  No  | All of it                                                                                           |    3     |
| Documents                        | Certificates, expiry, verification                     |  No  | Left out by decision; papers stay with the HR office                                                |    –     |
| Employee record                  | Full personal and job details                          | Have | **Built:** see section 3                                                                            |    –     |
| Exam duty                        | Allotment and swaps                                    | Have |                                                                                                     |    –     |
| Exit                             | Resignation, handover, no-dues, letters                | Have | **Built:** resignation, approval, no-dues, handover list, letters                                   |    –     |
| Grievance and Internal Committee | Confidential complaints                                |  No  | Helpdesk is not confidential enough for this                                                        |    2     |
| Helpdesk                         | Tickets                                                | Have |                                                                                                     |    –     |
| Hiring                           | Vacancy, applications, interview, offer                | Part | Starts at the offer; no vacancy, applicants or interview scores                                     |    3     |
| Joining                          | Approval, checklist, letter, login                     | Have | Checklist is tick-boxes, no files                                                                   |    –     |
| Leave                            | Rules, balances, approval, carry-over                  | Part | **Built:** maternity, paternity, compensatory off; off until JCET approves the rules                |    1     |
| Letters                          | Service, experience, relieving, NOC                    | Part | **Built:** relieving and experience. Service certificate and NOC are missing                        |    3     |
| Mobile                           | Android app, iPhone web app                            | Have | Real-phone testing                                                                                  |    –     |
| On-duty                          | External exams, conferences                            | Have |                                                                                                     |    –     |
| Payroll                          | Salary sheet, PF, ESI, TDS, payslips                   |  No  | Left out by decision; stays with the accounts office                                                |    –     |
| Privacy                          | Notice, access log, retention, breach steps            | Part | **Built:** each view of private details is recorded. Notice, retention and breach steps are missing |    1     |
| Promotion history                | Designation and department changes                     | Have | **Built:** dated service history                                                                    |    –     |
| Qualifications                   | Degrees                                                | Have |                                                                                                     |    –     |
| Reports                          | Attendance, leave, workload, continuity                | Have |                                                                                                     |    –     |
| Research                         | Papers, patents                                        | Part | Projects, consultancy, books, PhD guidance, citations                                               |    2     |
| Security                         | Roles, limits on access                                | Part | No two-step sign-in for HR and Super Admin                                                          |    2     |
| Substitution                     | Class cover, swaps                                     | Have | Not found in the other systems we read                                                              |    –     |
| Timetable                        | Clash checks                                           | Have |                                                                                                     |    –     |
| Training (FDP)                   | Courses, hours, certificates                           | Have | **Built:** courses, length and certificate numbers                                                  |    –     |
| Workload                         | Hours by designation                                   | Part | Our limits differ from AICTE's; see section 5                                                       |    1     |

## 3. Staff record: what we now hold

AISHE asks for a form for **every teacher**. Checked against it:

| AISHE field                                          |                 Ours                 |
| ---------------------------------------------------- | :----------------------------------: |
| Name, designation, joining date, email, mobile       |                 Have                 |
| Nature of appointment, highest qualification         |       Have, in AISHE's options       |
| Gender, date of birth                                |                 Have                 |
| Social category, religious community, disability     |                 Have                 |
| Date of joining the teaching profession              |                 Have                 |
| NET/SLET or other eligibility                        |                 Have                 |
| Subject group                                        |                 Have                 |
| Years in non-teaching work                           |                 Have                 |
| Status change (left, retired, promoted) and its date |      Have, from service history      |
| PAN, Aadhaar                                         | Not stored; copy from the paper file |
| Selection mode (direct, CAS, promotion)              |                  No                  |

"Have" means there is a place for it. HR must still fill in the details, one by one or from a CSV file. This list comes from the older AISHE instructions we could read, so check the current form on the portal.

We also hold address, emergency contact, blood group, AICTE and VTU numbers, ORCID and Scopus ID.

**How it is kept private.** Only HR Admin, Super Admin and the person can read these details. Each time someone else's details are opened, CampusHR records who did it. The audit log keeps field names, never values. Because PAN and Aadhaar are not stored, the earlier advice to encrypt them and show only the last four digits no longer applies. Nominee details are left out because they are used for PF, gratuity and insurance, which are outside CampusHR.

## 4. Salary and file storage: not in CampusHR

Both are left out by decision, and so are PF, bank details and leave encashment. The accounts office keeps salary records, and the HR office keeps certificates and medical proofs on paper. AICTE can ask for salary statements, so those must still be available from accounts.

## 5. What the rules ask for

| Rule                                                                                                | Source                                                               | Ours                                                                     |
| --------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Biometric attendance for regular faculty                                                            | AICTE handbook 6.14(j)                                               | Have; machine still to connect                                           |
| Aadhaar/PAN linking for faculty where applicable                                                    | AICTE handbook 6.14(i)                                               | Outside CampusHR; the numbers are not stored                             |
| One teacher per 20 students in UG engineering, in the ratio 1 Professor : 2 Associate : 6 Assistant | AICTE handbook Annexure 5                                            | No; we hold no student numbers                                           |
| Grievance system and Internal Committee                                                             | AICTE handbook 6.14(k), 6.48                                         | No                                                                       |
| Faculty profiles on the college website: date of birth, experience, papers, projects, patents       | AICTE handbook 18.8                                                  | Part; no website export                                                  |
| Weekly teaching hours: Assistant 18, Associate 14, Professor 12, Principal 6, HOD 2 fewer           | AICTE 2019, from a college's summary                                 | Ours: 14–18, 12–16, 10–14. No limit for Principal or HOD                 |
| Yearly score out of 100, used for promotion                                                         | AICTE 2019, from a college's summary                                 | Built; marks to be confirmed. No promotion check                         |
| Internal Committee where there are 10 or more staff                                                 | POSH Act, from legal commentary                                      | A college duty; we could support it                                      |
| Data protection: notice, security, one-year logs, breach report in 72 hours                         | DPDP Rules, from legal commentary; main duties start around May 2027 | Part                                                                     |
| Final pay within two working days of leaving                                                        | Labour Codes, from legal commentary                                  | A duty of the accounts office; the exit has an accounts tick, no amounts |

The AICTE yearly score uses: teaching 25, student feedback 25, department work 20, institute work 10, confidential report 10, society 10. That summary's own total page splits the points differently, so confirm against the regulation. The new appraisal form uses these same maximums until JCET confirms them.

The appraisal form shows weekly hours, attendance, publications, completed work, exam duties and training beside it. They never produce a mark. Teachers type in their own student feedback average, because CampusHR does not collect feedback.

## 6. What to build, in order

**Step 0. Launch.** Finish section 1.

**Step 1. The staff record: built**

- [x] Personal details, kept private
- [x] Service history with dates
- [x] Exit, no-dues, handover list and letters
- [x] Leave types: maternity, paternity, compensatory off (waiting for JCET's rules)
- [x] Reminders: probation, contract, retirement, overdue exit
- [x] AISHE worksheet (check it on the live portal)
- [ ] Workload limits agreed with the Principal

**Step 2. Accreditation and appraisal**

- [x] Training (FDP) records
- [x] Yearly appraisal (waiting for JCET's form and marks)
- [ ] Wider research records: projects, consultancy, books, PhD guidance
- [ ] Student numbers per department, for the ratio reports
- [ ] Confidential grievance channel
- [ ] Two-step sign-in for HR and Super Admin

A promotion eligibility check was dropped. Every rule would start empty, so every answer would be "unknown". Look at it again once JCET confirms its promotion rules and has a few years of final appraisals.

**Step 3. Useful later**

Vacancies and interviews, claims, assets, shifts, disciplinary records, WhatsApp or SMS alerts.

**Do not build:** student ERP, fees, payroll, PF, file storage, Aadhaar or PAN storage, GPS tracking, an AI assistant. They are outside HR, or cost more than they return.

## 7. Ask the college first

1. What are JCET's written service rules (leave, probation, notice, retirement age)?
2. Will the college pay for a paid hosting plan?
3. Does JCET follow AICTE promotion rules, or its own?
4. Which form does JCET use for yearly appraisal today?
5. Is it right that only HR Admin, Super Admin and the person see category, date of birth and emergency contacts?
6. Who sits on the Internal Committee and grievance committee?

Questions about the new features are in [Before you deploy](../deploy/PRODUCTION_RUNBOOK.md#questions-still-open-for-the-college).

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
