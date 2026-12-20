# CodeVthManvya
Local assessment workspace, version 0.4. Use Node 24.12+ and run npm ci for a fresh install. Read [FIREBASE_SETUP.md](FIREBASE_SETUP.md) before enabling managed identity. See [AUTH_SECURITY_AUDIT.md](AUTH_SECURITY_AUDIT.md) for release blockers.

Work directly in C:\Code with Manvya. Double-click Start.cmd or run npm start from the project root. Open the URL printed in the terminal. Local startup tries ports 3170 through 3179 in order. An explicit PORT or Docker port stays fixed. Keep the terminal open. Stop with Ctrl+C. The experimental SQLite warning is expected.

1. Choose Create an account and enter a new organization name. Use a unique password of at least 16 characters. Use synthetic data only.
2. As owner, add four-option questions under Questions. Under Publish select the questions and timer. Set optional local opening and closing times. Closing cuts short late attempts. Click Overview to refresh availability. Use Revise to make a new question version without changing existing exams.
3. Under Members create a one-use Student or Trainer code. Copy it privately. Use a separate browser profile to register with the code and leave the organization blank. Existing accounts can join via Workspace.
4. Start as a student. Refresh and choose Resume to recover saved answers. The server closes expired attempts on the next relevant request. Check Results and export CSV. Refresh the staff page to see new attempts.
5. Sign out ends this session. Use the account controls to sign out everywhere.

Run node --test tests/core.test.mjs from the root. The test uses port 3189 and a disposable database. For backups stop the server, copy local.sqlite to protected storage and restore only while stopped. Keep the database out of source control. The archive excludes local accounts.

See BUILD_STATUS.md before evaluating for deployment.

## Upgrading
Stop the previous server before upgrading. Back up local.sqlite and keep it in the project root. Startup applies migrations through 007 automatically. Restore the backup with the older release to roll back.

Open Coding as owner or trainer to publish instructions, a language and optional starter text. Students open a task, type a solution and wait for Saved before leaving. Ctrl+S also saves. A stale tab cannot overwrite newer drafts. Submission locks the solution. Staff open Review and expand a submission to release a final score and feedback. Students reopen the task to see the grade. The plain text editor has no local compiler. Optional remote checks are disabled by default. MCQ reports remain separate under Results.

## Version 0.3
Use Docker-Start.cmd for the separate Docker build, or Start.cmd for the tested Node version. See DEPLOYMENT.md and TESTING.md.
Publish lets you restrict an exam to selected students. Members lets the owner suspend or restore access and inspect recent activity. Workspace lets users change passwords and revoke other sessions.

Under Workspace, review browser labels and expiry across your organizations and sign out another session. Browser labels are approximate. The header Sign out action ends the current session. Owners can revoke unused codes under Members by matching the eight-character reference. Share only the full invitation code. Back up the database before starting the updated API, which applies migration 005. Restart any optional worker after migration.

Restart the API to apply migration 006 before restarting the optional worker. Under Coding > New challenge, load the Python example or enter a reference program in the challenge language. Publish and open Review to compare submissions. Reopen Review to update results. With judging enabled and private checks provided, the worker tests the reference independently after publication. A failed reference does not block publication or change student grades. Replace example checks for graded use.

## Practice preview
Choose Personal practice during registration to study without an invitation. A tutor or institute account can publish work and invite students. An invitation determines your role in the inviting workspace. Use Ctrl+K to find pages and assessments. The menu button hides or restores navigation.
In Practice, filter by topic, difficulty, preparation or progress. Open an exercise and use Save progress to keep a private draft, revision note and bookmark. Progress is self-reported. Staff can use Create coding assignment to prefill a challenge, inspect it and publish explicitly. Personal notes and drafts are never copied to that challenge.
Run node scripts/content-report.mjs to refresh CONTENT_MANIFEST.json after content checks. Run node --test tests/*.test.mjs for all test files and node tests/browser.mjs for the browser flow. See TESTING.md for browser dependencies.

## UI redesign
Run Start.cmd in this folder. Use the URL printed by Node. Sign in from the header. Start Coding creates a personal workspace after registration. Select Explore for Institutes to compare account types. Use Ctrl+K for keyboard search.
The battery example uses the actual sequence and computes the minimum reserve as each step changes. Exercise drafts and assessments remain separate. The editor supports line numbers, text sizing and focus mode. Use the range control on wide screens to adjust the split. Review flags are local to the current browser tab. Submitted answers still use the server.
See UI_UX_AUDIT.md, REDESIGN_STATUS.md, UI_UX_SCORECARD.md and evidence/ for review records.
