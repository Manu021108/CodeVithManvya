Users join organizations through memberships. Sessions select one membership. Invites grant one role once. Immutable questions form published exams by ordered ID list. Attempts belong to one user and exam, whose organization determines scope. Audit entries record organization and actor.

Migration 002 links each revision to its unique predecessor. Exam windows are optional UTC epoch milliseconds. Challenges belong to organizations. Solutions use challenge and student as a compound key. The revision number prevents lost draft updates. Submission locks the source. Each submission accepts one final grade.
003 adds suspension and indexes. 004 adds optional JSON student audiences, private challenge checks and one queue job per submitted solution.

005 adds unique management IDs to sessions and invites, backfills existing records, and indexes active lists by owner and expiry. Legacy sessions have an unknown browser.
006 stores one optional reference_programs row per challenge. The parent challenge supplies organization ownership and language. Worker state and counts are independent of student jobs.

005 adds session and invite references. 006 stores reference programs for staff. 007 preserves existing institutions, adds organization kind and stores practice by composite membership and slug. Revisions prevent one stale tab from overwriting another. A missing practice record is a new exercise.

008 introduces managed identity bindings, account security and session changes. Pre-upgrade sessions expire during migration. See FIREBASE_SETUP.md for migration and recovery instructions.
