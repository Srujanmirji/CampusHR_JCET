# Mobile Tasks

This checklist tracks the native Android app. iPhone delivery is tracked under [FE-016](FRONTEND_TASKS.md#fe-016-iphone-pwa).

## MB-001 Setup

- [x] Expo
- [x] TypeScript
- [x] Router
- [x] Query client

## MB-002 Authentication

- [x] Login
- [x] Secure token storage
- [x] Logout

IOS-003 simulator restart and automated session evidence: [Native sessions](../mobile/ios-docs/NATIVE_SESSION.md). Physical-device QA remains open.

## MB-003 Home

- [x] Today’s regular classes (own employee only)
- [x] Attendance summary (read-only)
- [x] Casual leave balance and link to full balances
- [x] Latest notification preview and unread count

IOS-004 uses existing APIs with independent failure/empty/loading states and refresh. [Home evidence and remaining limits](../mobile/ios-docs/HOME.md).

## MB-004 Timetable

- [x] Daily own timetable with server period timings
- [x] Dated week navigation and exact-date substitution duties

[IOS-005 verification and limits](../mobile/ios-docs/TIMETABLE.md).

## MB-005 Attendance

- [x] Own today status, punches and recorded duration
- [x] Own monthly attendance history
- [x] Permission-gated explicit check-in/out
- [x] Submit and track correction requests

[IOS-006 evidence, UTC policy and ambiguous-write limits](../mobile/ios-docs/ATTENDANCE.md).

## MB-006 Leave

IOS-007 connects validated own/year-scoped records and HOD recommendations to the API. Simulator and disposable-service checks are recorded in [Leave integration](../mobile/ios-docs/LEAVE.md).

- [x] Apply
- [x] View status
- [x] Cancel

## MB-007 Notifications

- [x] Remote push implementation: private session-owned registration, durable sender/receipts, permission UI and safe taps (IOS-010)
- [ ] Verify Android remote push on a physical device with the staging API and Firebase credentials. Cover foreground, background, cold start, notification taps, logout and account switching.
- [x] In-app: paged own inbox, shared unread count, confirmed read/read-all, authenticated live refresh and safe links (IOS-009)

See [notification verification](../mobile/ios-docs/NOTIFICATIONS.md).

## MB-008 Profile

- [x] Own employee record and allowed phone edit; session-aware password change (IOS-011)
- [x] Own documents, native selection/transport, review status and protected preview (IOS-011); verify the picker and PDF preview on Android in MB-010

See [Profile evidence and limits](../mobile/ios-docs/PROFILE_AND_DOCUMENTS.md).

## MB-009 Substitution

- [x] Replace the local assignment demonstration with server-backed coverage (IOS-008)
- [x] Read own dated duties from the server (Home and Timetable; IOS-005)
- [x] HOD candidate selection, assignment and undo through the API
- [x] Verify cross-account updates and conflict/unknown-outcome handling (IOS-008); verify the HOD and recipient flows on Android in MB-010

See [substitution integration](../mobile/ios-docs/SUBSTITUTION.md) for verification and remaining limits.

## MB-010 Role-Based Navigation & Principal Experience (Phase 2 Parity)

- [x] Canonical role helpers matching `backend/src/modules/auth/permissions.ts` (`mobile/lib/roles.ts`)
- [x] Role-specific Home screens (`PrincipalHome`, `HodHome`, `FacultyHome`, `StaffHome`)
- [x] Role-gated bottom tabs and deep-link redirects (`Faculty`, `HOD`, `Principal`, `Non-Teaching Staff`)
- [x] Principal executive summary API (`GET /api/v1/reports/summary`), leave escalation queue, and On-Duty sanction workflow
- [x] Automated unit tests (`mobile/checks/role-navigation-phase2.test.mjs`); physical-device UI walkthrough remains pending (IOS-013)

## MB-011 Live Academic Calendar & HOD Action Queues (Phase 3 Parity)

- [x] Replace hardcoded VTU calendar in `app/(tabs)/timetable.tsx` with `GET /api/v1/academic-calendar/overview` (`getCalendarOverview`, `mergeUpcomingCalendarItems`)
- [x] Replace hardcoded attendance correction count in `components/home/HodHome.tsx` with real department pending corrections (`getDepartmentAttendanceCorrections`)
- [x] Add HOD Action Center queues for Leave, Attendance Corrections, On-Duty recommendations, Submitted Work Assignments (`fetchWorkAssignments`), and Faculty Substitution coverage
- [x] Deep-link query params for `app/work-assignments.tsx` (`view`, `status`) and `app/(tabs)/leave.tsx` (`category`) + focus/foreground refresh
- [x] Automated unit tests (`mobile/checks/calendar-hod-phase3.test.mjs`); physical-device UI walkthrough remains pending (IOS-013)

## MB-012 Refinement, TypeScript, Document Expiry & Notification Routing (Phase 4)

- [x] Resolve all mobile TypeScript errors (`types/react-native-safe-area-context.d.ts`, `types/expo-router-routes.d.ts`, `timetable.tsx` style fixes) — `npm --prefix mobile run typecheck` passes with 0 errors
- [x] Document expiry status indicators (`Valid`, `Expiring Soon` <=30d UTC, `Expired`, `No Expiry Date`) in `lib/documents-api.ts` and `components/profile/DocumentsPanel.tsx`
- [x] Notification deep-link routing (`homeNotificationRoute` & `NotificationRoute` in `lib/home-api.ts`, `lib/push-sync.ts`, `lib/push-context.tsx`, `app/notifications.tsx`) covering Leave, Attendance, On-Duty, Exam Duty, Work Assignments, Documents, Substitution, Timetable, Academic Calendar, Circulars, and role/permission guards
- [x] Automated Phase 4 test suite (`mobile/checks/phase4-expiry-notifications-hod.test.mjs`) and supported `npm --prefix mobile test` script (29/29 passing)
- [x] Metro JS bundle export verified in a clean `!`-free Windows path (`C:\Projects\CampusHR_JCET`); physical-device QA (`IOS-012`/`IOS-013`) remains open

## MB-013 Final Testing, Bundle Verification & Release Readiness (Phase 5)

- [x] Clean Windows clone without `!` (`C:\Projects\CampusHR_JCET`, `npm ci`) resolves monorepo `expo-router/entry` and exports Android (`1886` modules, `5.5MB` `.hbc`) and iOS (`1863` modules, `5.4MB` `.hbc`) Hermes bundles cleanly via `npx expo export --platform android --platform ios`
- [x] Automated verification: `npm --prefix mobile run typecheck` (0 errors), `npm --prefix mobile test` (29/29 passed), `npm --prefix backend test` (143/143 passed with `backend/.env`)
- [x] `expo-doctor` and build prerequisite audit: `20/20` checks pass after `npx expo install --fix` (SDK 58 minor/patch alignment) and removing deprecated top-level `splash` key from `mobile/app.json`
- [x] Generate internal staging APK via EAS (`eas build --platform android --profile staging-apk` — Build ID `a68f84df-9a1b-4bb6-a431-36cec8a75c54`, `versionCode` `7`, `in.jcet.campushr`, APK artifact published)
- [ ] Complete physical-device QA (`IOS-012`/`IOS-013`) using the generated staging APK

## MB-014 CampusHR Branding, Dependency Alignment & Staging APK Release

- [x] Integrate CampusHR branding assets (`mobile/assets/campushr-icon.png`, `1024x1024` `icon.png`, `1024x1024` safe-zone `adaptive-icon.png` with `#0B0456` background, and separate `splash-icon.png` via `expo-splash-screen` plugin) while preserving existing `jcet-*.png` assets
- [x] Update `mobile/app.json` (`icon`, `android.adaptiveIcon`, `expo-splash-screen` plugin) and `.easignore` (exclude heavy `design/` mockups while retaining `design/mobile-v2/tokens.json` for Metro bundling)
- [x] Align Expo SDK 58 dependencies (`npx expo install --fix`) so `npx expo-doctor` passes `20/20` checks
- [x] Verify Railway staging HTTPS connectivity (`https://campushr-jcet-staging.up.railway.app/api/v1/health` HTTP 200, `/ready` HTTP 200, `/auth/me` HTTP 401, `POST /auth/login` HTTP 400) and release-mode demo fallback guard
- [x] Build installable Android APK via EAS (`a68f84df-9a1b-4bb6-a431-36cec8a75c54`, `version` `0.1.0`, `versionCode` `7`, `staging-apk`)
- [ ] Physical Android device verification (launcher icon, splash screen, login/logout, role dashboards, workflows, deep links, documents, push notifications)

## MB-015 Android release

- [ ] Build the staging APK from the release candidate and install it on a physical Android device.
- [ ] Verify sign-in, account switching, timetable, attendance, leave, notifications, and document upload and preview with the applicable roles.
- [ ] Verify TalkBack, large text and primary touch targets. Record device, Android version, build and API versions, and any release-blocking defects.
