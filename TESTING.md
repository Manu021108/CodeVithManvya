# Verification record
Windows host, Node 22.19, synthetic data. Run from the root.

- node --test tests/core.test.mjs runs the database and API suite on 3189. Nine TAP tests passed including parent scenarios. Coverage includes SQL migration, login, invitation replay, tenant boundaries, schedule and eligibility, private drafts, revisions, score persistence, suspension, password rotation, invalid bodies, origin validation and restoration. The Judge0 transport is simulated. No live code ran.
- node tests/browser.mjs runs a real Chromium workflow on 3194 with isolated browser profiles. Requires playwright-core and its matching Chromium, or PW_CORE pointing to an existing Playwright core directory. Passed with Playwright 1.64.1 and Chromium 156.0.8078.4. Owner publishes MCQ and code tasks, mobile student resumes after reload, submits, and reads trainer feedback. Mobile viewport is 390 pixels wide. This is not a full accessibility audit.
- node tests/load.mjs on 3195 ran 500 state requests with concurrency 10, one authenticated owner, 20 questions and assessments, in-memory SQLite. Observed 498 requests/second and 27.1 ms p95 in a local run. No network, persistent-disk or multi-tenant capacity claim.
- docker compose config --quiet passed. Engine access denied on both Windows named pipes. Image, container health, workflow on GitHub and remote deployments remain unverified.
- Unrun gates include live worker failure and isolation, billing, recovery email, production-scale tests, accessibility audit, third-party security review, image scanning and staging rollback.

2026-12-20 update. All 12 Node tests passed including schema 005 backfill, owner-only invitation revocation and account-scoped session deletion. Chromium 156 passed with PW_CORE set to the installed Playwright core directory and PW_BROWSER set to the headless shell executable. Browser assertions include the unchanged title, current session indicator and invitation revocation.

## 0.4 workspace run
39 TAP tests passed including 26 catalog tests. Chromium 156 passed the extended workflow including saved notes across reload, filtering, staff assignment, personal signup, keyboard search and sidebar toggling. API tests verify account and tenant separation and stale edit rejection. Local 500-request synthetic dashboard run with 10 concurrent requests measured 37.3 ms p95 and 345 requests per second. No production capacity inference.
