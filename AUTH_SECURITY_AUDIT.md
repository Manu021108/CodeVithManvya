# CodeVthManvya authentication and authorization audit

**Release decision: private evaluation only. Live Firebase configuration, deployment verification and independent security testing remain outstanding.** The requested 9.8/10 has not been demonstrated.

## Scope and method

Reviewed the browser, Node HTTP request boundary, SQLite schema and migrations, session and invitation stores, authorization on assessment and practice resources, identity providers, restore script, environment and Docker setup. This is an engineering review guided by OWASP ASVS 5.0.0 themes V3 (browser), V6 (authentication), V7 (sessions), V8 (authorization), V9–10 (tokens and OAuth), V11 (cryptography), V13–14 (configuration and data) and V16 (logging). It is not an accredited ASVS assessment. No third-party application was targeted.

Before migration, scripts/backup.mjs made and verified pre-auth-1797767810818.sqlite. The workspace contained one pre-existing account. Migration 008 preserved counts in nine tables (users, org, member, questions, exams, attempts, challenges, solutions and practice). Foreign-key check returned zero violations and integrity_check returned ok. Old session tokens were intentionally invalidated once. Existing passwords are not bulk-converted. Original invitation records survive but older unbound invitations cannot be redeemed under verified identity mode. Reissue them with an address.

## Findings and remediation

|Priority|Baseline exposure or gap|Change and residual risk|
|---|---|---|
|High|No verified ownership for email or provider linking|Firebase Web SDK supports password, Google and GitHub, with Admin SDK verification, recent sign-in, verified email, provider allowlist, revocation checks, project pinning and a one-use token digest. Legacy linking also requires the original password and any current app factor. Live provider testing is pending.|
|High|Role logic treated every non-student as staff|Explicit allowed roles, separate capabilities, membership checks, scoped queries and student attempt checks. Unknown roles fail closed. Application-enforced isolation still needs independent review.|
|High|No admin delegation boundary or batch resource boundary|Only owners issue Administrator invitations. Admins manage students, trainers and assessments within their own workspace. They cannot manage other admins, appoint admins or transfer ownership. Batches are independent child workspaces with their own members. Suspending access to one does not automatically suspend another.|
|High|Invitation bearer could be used by a different person|In Firebase and SMTP modes invitations require the recipient's verified address. Role is stored server-side. Revocation, 24-hour expiry and atomic consumption remain. Local unverified development still uses bearer invitations and must remain isolated.|
|High|No MFA, forgot-password or controlled recovery|Firebase handles password resets and verification. Optional SMTP mode implements hashed 15-minute purpose-specific codes. Application TOTP uses encrypted per-account secrets, enrollment confirmation, time-step replay rejection and eight single-use recovery codes stored as digests. No support bypass. Loss of all factors requires an approved manual recovery policy.|
|High|No recovery grace period on account removal|Verified users can request removal after fresh credentials, second factor when enrolled and DELETE confirmation. Sessions are invalidated. A shared workspace owner must transfer ownership first. Reauthentication can cancel within seven days. Hourly cleanup removes the Firebase identity first where configured and anonymizes the local record. Historical grades, author records, audits, other workspace content and backups may remain. This is not a full erasure guarantee. Live cleanup needs a dedicated test.|
|Medium|Legacy scrypt settings and no upgrade path|New local passwords use Argon2id with 19,456 KiB, two passes, parallelism one and library-generated salts. Successful legacy verification triggers migration. Firebase manages its own password policy and storage. Linking replaces the old local verifier with a non-password value.|
|Medium|Eight-hour sessions lacked idle expiration|Opaque 256-bit random cookies, server-side digests, 30-minute idle and eight-hour absolute lifetimes. Session rotation on sign-in, role/workspace transition and sensitive changes. Current-device, selected-session and all-device revocation. Secure __Host- cookie for configured HTTPS. Strict SameSite, HttpOnly and exact Host and Origin checks. TLS termination is not yet tested.|
|Medium|Global in-memory login limits were lost on restart|SQLite source and account limits, bounded password work, recorded denials and an alert on repeated attempts. Account bucket counts all attempts and can produce false alarms. A proxy shares one source bucket. Distributed and edge controls remain required.|
|Medium|Incomplete security events|Workspace shows recent security activity. Optional SMTP sends custom alerts. Firebase manages verification and password reset, not arbitrary alerts. Logs are not tamper-evident or centralized.|
|Medium|Browser injection risk and session exposure|CSP, frame restrictions, no-store, no-referrer, text-only output for security events, escaped workspace content and JSON-only same-origin state changes. Firebase uses in-memory client persistence. Further CSP review, dependency monitoring and secure browser testing are required.|

## Permission policy

|Action|Owner|Administrator|Trainer|Student|
|---|---|---|---|---|
|Create, publish and grade in workspace|Yes|Yes|Yes|No|
|Issue trainer or student invitations|Yes|Yes|No|No|
|Manage trainer or student access and read workspace audit|Yes|Yes|No|No|
|Appoint, suspend or restore administrators|Yes|No|No|No|
|Transfer ownership to an active admin|Yes, recent login required|No|No|No|
|Create private batch|Tutor or institute owner|No|No|No|
|Submit assessed answers|No|No|No|Eligible students only|
|Manage own security and private study records|Yes|Yes|Yes|Yes|

There is no public platform-admin registration. Tutor and institute are workspace types. Owners control their own workspace. Roles are not accepted from public sign-up payloads. A missing Firebase project leaves local-only development mode. It does not supply verified production identity. An existing Firebase-linked database refuses to revert to that mode.

## Test evidence

- tests/core.test.mjs and tests/catalog.test.mjs reported 39 TAP passes. Most are catalog checks. Security-relevant coverage includes revocations, password rotation, membership boundaries, restricted tests, grading permissions, origin and invalid-body rejection and backup restoration.
- tests/browser.mjs passed in Chromium using disposable workspaces. It completed real local password sign-in, TOTP enrollment from an authenticator secret, confirmation, logout all, missing-factor denial, recovery-code login, a batch switch, text escaping, exam recovery and grading. No Firebase login was simulated.
- tests/auth.test.mjs printed four passing scenario results covering legacy upgrade and MFA replay, SMTP verification/reset and deletion cancellation, admin escalation and batch isolation, throttling and alerts. A local SMTP receiver delivered messages to the test harness, without external delivery. Automatic review subsequently blocked the command due to an unexpected request to dc.services.visualstudio.com with an unknown payload. A separate tooling inspection was also blocked. The four test results are provisional. They are not a verified clean suite exit. Resolve telemetry policy and repeat in a dedicated network-isolated test environment before release.
- Startup and health on migrated local.sqlite passed. The public config contained only Firebase web config or null, email mode and MFA availability. The generated MFA key was not returned. Local npm audit --omit=dev reported zero known vulnerabilities at check time. This is not a security guarantee.
- Firebase web assets built successfully. The local Node 22 runtime is below the declared engine for installed Firebase web tooling. Use Node 24.12 or newer for reproducible deployment builds. Live OAuth, SMTP internet delivery, hosted reset links, TLS ingress and the revised Docker image were not verified.

## Measurable assurance score

Each of 20 selected release gates is worth 0.5 points. Only completed checks with a verified exit receive credit. The score is evidence coverage for this implementation, not an OWASP score, breach probability or independent rating.

|Gate|Evidence|Credit|
|---|---|---:|
|1. Account and resource migration|Workspace SQL counts and integrity|0.5|
|2. Local sign-in and password rotation|Core and Chromium|0.5|
|3. Revocation and session ownership|Core and Chromium|0.5|
|4. Invitation use and revocation|Core and Chromium|0.5|
|5. Workspace denial|Core|0.5|
|6. Resource eligibility and role rejection|Core|0.5|
|7. CSRF origin denial and malformed body|Core|0.5|
|8. TOTP activation and missing-factor rejection|Chromium|0.5|
|9. Recovery code sign-in|Chromium|0.5|
|10. Workspace text escaping|Chromium|0.5|
|11. Backup and restoration|Core and verified snapshot|0.5|
|12. Config exposure and local health|Local startup|0.5|
|13. Standalone auth suite including throttling, MFA replay and SMTP|Provisional, blocked final status|0|
|14. Live Firebase registration, email verification and reset|Credentials needed|0|
|15. Google OAuth and GitHub OAuth|Provider setup needed|0|
|16. Legacy linking, revoked tokens and lost-provider access|Live test needed|0|
|17. Final deletion, external identity cleanup and retention review|Pending|0|
|18. HTTPS, edge limits and multi-instance behavior|Pending|0|
|19. Independent ASVS review and abuse tests|Pending|0|
|20. Production secrets, delivery alerts and operational checks|Pending|0|

**12 of 20 gates passed, equivalent to 6.0/10 verified gate coverage.** This coarse rubric cannot distinguish 9.8 from 10. No launch recommendation follows from the numerical score alone.

## Operator inputs and release blockers

See FIREBASE_SETUP.md for exact actions. Required inputs are your Firebase project and web app settings, authorized hostname, Admin credentials via a protected identity, provider activation and GitHub OAuth registration. Configure the callback displayed by Firebase in GitHub. No OAuth secret belongs in chat or a browser bundle. The final public domain remains unspecified. Optional SMTP is only needed for custom alerts when using Firebase. Owner-only admin grants were confirmed. Confirm retention requirements, cross-batch suspension policy, account transfer obligations, forced MFA policy for privileged users and a lost-factor support process before deployment.

The generated .env is private. Preserve MFA_KEY separately. Do not commit credentials, local SQLite databases or snapshots. Back up before enabling a Firebase project. To roll back, stop writers and use the previous code with a protected matching snapshot in a new location. Reconcile new accounts, passwords and revocations before any rollback. Never downgrade a live linked identity to an older password snapshot.

The existing production guard remains. No external deployment was performed.

## Reference standards
- [OWASP ASVS 5.0.0](https://owasp.org/www-project-application-security-verification-standard/)
- [OWASP Password Storage](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)
- [OWASP Session Management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html)
- [OWASP Forgot Password](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html)
- [OWASP Multifactor Authentication](https://cheatsheetseries.owasp.org/cheatsheets/Multifactor_Authentication_Cheat_Sheet.html)
- [Firebase Admin token verification](https://firebase.google.com/docs/auth/admin/verify-id-tokens)
- [Firebase session management](https://firebase.google.com/docs/auth/admin/manage-sessions)
