# Master Task Plan

## Phase 0 — Foundation

- [x] Finalize PRD
- [x] Finalize roles
- [x] Finalize database
- [x] Finalize API conventions
- [x] Finalize design system

## Phase 1 — Auth & Core

- [x] Authentication (including email password reset via Resend)
- [x] RBAC
- [x] Employee management
- [x] Department management

## Phase 2 — Daily HR

- [x] Attendance
- [x] Leave
- [x] Notifications

## Phase 3 — Academic HR

- [x] Timetable
- [x] Faculty workload
- [x] Smart substitution (notifying the substitute waits for Notifications)

## Phase 4 — HR Operations

- [x] Reports & CSV exports
- [x] Persisted Institutional Settings & Audit Logs
- [x] Documents *(retired in December 2026 Vercel serverless migration; no in-app file storage in v1)*

## Phase 5 — Mobile

- [x] Android faculty, staff, HOD & Principal app implementation (`v1.0.0`, EAS `production` & `production-apk` profiles)
- [ ] [Android device QA and release](MOBILE_TASKS.md#mb-015-android-release)
- [x] Android notifications *(30s live polling + email active; remote push disabled on Vercel Hobby)*
- [ ] [iPhone PWA physical-device acceptance](FRONTEND_TASKS.md#fe-016-iphone-pwa)

## Phase 6 — Advanced

- [ ] Recruitment
- [x] Helpdesk
- [x] NAAC/NBA reports
- [ ] AI assistant

## Phase 7 — Staff records (built, not deployed)

- [x] Private personal details, service history and HR reminders
- [x] Exit with no-dues, handover list and letters
- [x] Compensatory off, maternity and paternity leave types
- [x] Training records and yearly appraisal
- [x] AISHE teacher worksheet
- [ ] [Before you deploy](../deploy/PRODUCTION_RUNBOOK.md#before-you-deploy-staff-records-release)
