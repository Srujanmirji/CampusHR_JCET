# Backend Security

## Authentication

- Password hashing with Argon2 or bcrypt
- Short-lived access tokens
- Refresh token rotation
- Logout token revocation strategy

## Browser and native sessions

Browser auth keeps refresh tokens in HttpOnly SameSite=Strict cookies. Native auth uses explicit `/auth/native/*` routes with refresh credentials in JSON; it rejects `Origin` and `Cookie` headers, sets `Cache-Control: no-store` and emits no cookies. This is transport separation, not device attestation.

Both reuse the same hashed session store, rotation/replay protection, revocation and login/password-attempt limits. Never log or include refresh credentials in URLs. Native secure-storage and restart requirements are documented in [NATIVE_SESSION.md](../mobile/ios-docs/NATIVE_SESSION.md); the native provider now uses this contract with refresh-only device-local secure storage and single-flight renewal.

## Authorization

- RBAC middleware
- Resource ownership checks
- Department-scope checks

## API Security

- Rate limiting
- CORS policy
- Helmet
- Payload size limits
- Input validation
- SQL injection protection via ORM
- Secure file upload validation

## Sensitive Data

Aadhaar, PAN, salary and bank details are **not stored**, so there is nothing to
encrypt or mask. Do not add them.

| Private information                                                                      | Who can read it                                                                                                      | What the audit log keeps                                                                 |
| ---------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Personal details (`employee_personal_details`)                                           | HR Admin, Super Admin and the person                                                                                 | Each view of someone else's details, each change (field names only) and each import      |
| AISHE worksheet (CSV with personal details)                                              | HR Admin and Super Admin                                                                                             | Each download, with the date and number of teachers                                      |
| Probation, contract and retirement dates                                                 | HR Admin, Super Admin, the Principal and the person                                                                  | Each change, with the dates                                                              |
| Exit reason and decision note                                                            | HR Admin, Super Admin, the Principal and an HOD who may decide it. The leaver sees them only if they raised the exit | Type, dates, status and section. Only whether the reason or note changed, never the text |
| Maternity and paternity leave: reason, certificate number, cover note and decision notes | The applicant, HR Admin, Super Admin and that request's approver roles                                               | The request without these details                                                        |
| Appraisal confidential report and total out of 100                                       | The Principal, and the HOD while it waits for them or if they wrote that review                                      | The change of status only, never marks or notes                                          |

The substitution list never names the type of leave, whatever it is, because any HOD
whose class is affected can see it. Its number of days comes from the dates only.

The Principal and Super Admin can read the audit log, which is why it holds names
of fields and not their values.

- HOD and Principal cannot see other people's personal details, including
  emergency contacts.
- A view of someone else's details is recorded before the reply is sent. If it
  cannot be recorded, nothing is returned.
- Replies with personal details, exits, the AISHE worksheet or the confidential
  report are sent with `Cache-Control: no-store`.
- Error messages about personal details never repeat the value that was sent.
- Exit notices are also emailed, so they never give the type, reason or note.
- No-dues notes are visible to everyone who can open that exit, including the
  leaver. Do not write anything private there.
- Super Admin has no screen for the confidential report, but could reset the
  password of a login that can read it. That is audit-logged and signs the person
  out.

Audit actions: `employee.personal_details.view`, `employee.personal_details.update`,
`employee.personal_details.import`, `employee.service_history.add`,
`employee.service_history.correct`, `employee.service_history.remove`,
`aishe.export`, `exit.create`, `exit.update`,
`exit.approve`, `exit.reject`, `exit.withdraw`, `exit.cancel`, `exit.clear`,
`exit.unclear`, `exit.complete`, `appraisal.start`, `appraisal.submit`,
`appraisal.review`, `appraisal.return`, `appraisal.finalise`, `appraisal.delete`,
`leave_adjustment.create`, `leave_policy.copy_year`.

Saving an appraisal draft, and adding or removing a training record, is not
audit-logged.

## Protected logins

Only a Super Admin can archive, or complete the exit of, someone whose login role
is Super Admin, Principal or HOD. Only a Super Admin can change those logins.
Nobody can archive themselves, or decide, edit, clear or complete their own exit.
All of these answer 403.
The rule looks at the login role, not the HOD post. HR Admin can still edit the
employee record of these people; that change is audit-logged.

## Audit

Mandatory audit logs for:

- Permission changes
- Employee changes
- Approvals

## Mobile attendance

IOS-006 adds optional explicit punch actions and a UTC date expectation. Conditional database writes prevent duplicate/concurrent explicit check-ins from turning into check-outs or overwriting recorded timestamps. Existing web toggle payloads remain supported. Own attendance/correction lists fail closed when the caller lacks an employee link; department lists fail closed without a department. An optional correction employee filter is combined with role scope, never used to bypass it. No migration or new permission is required.

## Remote push

Expo tokens are confidential routing credentials stored only in `push_devices`;
there is no token-list endpoint or token logging. Registration combines Bearer
permissions with the caller's current refresh-session ownership and approved
project validation. Bodies cannot set a user/session ID. Deregistration remains
available after notification permission loss. Revoked/expired/inactive sessions
and role permissions are checked before provider sends; refresh rotation transfers
registrations, and confirmed logout/password revocation removes them.

`push_deliveries` holds a notification/device association, attempts, lease and Expo
ticket ID, not a copy of private notification text. Lock-screen text is generic;
only opaque notification/recipient IDs leave the server. The app authenticates,
checks recipient ownership and fetches the owned notification before navigating.
Already accepted provider deliveries cannot be recalled, and offline logout cannot
confirm revocation. Document these limits and Expo/APNs data processing before
release. `PUSH_ENABLED` defaults off; enhanced Expo push security uses a server-only
`EXPO_ACCESS_TOKEN`. Never include it in mobile public configuration.

## Private document access (IOS-011)

Document bytes require Bearer authentication and the record-level `document.read` scope at `/api/v1/documents/:id/content` (GET/HEAD). The former public uploads prefix returns 404. File locators must stay inside the document upload directory; symlinks/non-files, unsupported signatures and oversized files are refused. Responses disable caching and MIME sniffing. Uploads validate metadata, calendar dates, size, signature and extension, and remove rejected copies. Uncertain database outcomes retain private bytes for reconciliation, preventing deletion of a possibly committed document. Own-scope list/count cannot fall back to all employees when an account lacks an employee link.

Web previews fetch authenticated blobs and release object URLs; an account change invalidates an in-flight download. Native previews disable WebView cache/cookies/JavaScript and external navigation. Native picker copies are cleaned before session restoration/login and on form/account lifecycle changes. Device-level verification remains IOS-012/013; server disk persistence, backup and malware scanning remain deployment concerns. No IOS-011 schema migration is needed.
