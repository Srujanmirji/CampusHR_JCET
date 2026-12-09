# CampusHR — JCET Hubballi

CampusHR is the HR and faculty management system for Jain College of Engineering
and Technology, Hubballi. The project has been approved by the HOD and is moving
from its approved interface toward a production system.

## Current status

| Part | State |
| --- | --- |
| Web app (`frontend/`) | API-backed employee directory, attendance, documents, leave, academic scheduling, announcements, work delegation, onboarding and reporting. Institutional Settings includes a labeled preview. |
| API (`backend/`) | Express routes enforce scoped permissions over PostgreSQL. Background jobs handle document reminders and configured email or push delivery. |
| Mobile app (`mobile/`) | Expo client with staff and HOD workflows, native authentication and optional push. See the mobile and launch checklists for deployment acceptance. |

Payroll is out of scope and is not part of this product.

## Product surfaces

- **Web app:** Admin, HR, Principal, HOD
- **Android app:** Faculty, Staff, HOD
- **Windows and iPhone:** Installable CampusHR web app (PWA)
- **Shared backend:** Node.js + Express + PostgreSQL (Prisma)
- **Realtime:** Socket.IO
- **Authentication:** JWT + RBAC
- **File storage:** Private server directory for document bytes, with metadata and access rules in PostgreSQL. Hosted environments need persistent storage.

## Quick start

Requires Node 24 and npm 11.

```sh
nvm use
npm ci
npm run dev:web     # http://localhost:5173 — needs the API for sign-in
```

Full setup, environment files, the API, the database and the mobile app:
see [SETUP.md](SETUP.md).

## Install CampusHR

Open the deployed CampusHR HTTPS address and install it from your browser.

- **Windows:** In Microsoft Edge, select the install icon in the address bar or open **Settings and more → More tools → Apps → Install this site as an app**. You can pin CampusHR to Start or the taskbar.
- **iPhone:** In Safari, open **Share → Add to Home Screen**.

Sign in with your regular CampusHR account. CampusHR requires a connection for sign-in and HR workflows. If you open the installed app while offline, it shows a reconnect page.

Track [Android delivery](tasks/MOBILE_TASKS.md#mb-010-android-release) and [iPhone PWA verification](tasks/FRONTEND_TASKS.md#fe-016-iphone-pwa).

## Repository layout

See [FILE_STRUCTURE.md](FILE_STRUCTURE.md). Specifications live in `product/`,
`design/`, `features/`, `shared/`, `backend/`, `frontend/`, `mobile/` and `tasks/`.

## College context

- Institution: Jain College of Engineering and Technology, Hubballi
- Established: 2017
- CET Code: E265
- PGCET Code: B036
- Address: 404/4/5, Hebballi Road, Sai Nagar, Unkal, Hubballi - 580031
- Phone: 0836-2002117
- Email: contactus@jcethbl.edu.in

## Core product goal

One unified HR platform for employee records, attendance, leave, timetable,
faculty workload, smart substitution, documents, reporting, notifications, and
college-specific academic HR workflows.
