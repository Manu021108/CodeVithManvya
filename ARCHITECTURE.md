# Local architecture
Browser → same-origin Node HTTP API → SQLite with foreign keys. Single writer, synchronous transactions after body parsing. Server sessions bind active organization. Membership checked on every request. Browser contains no scoring logic. No untrusted program execution.
Migration target is Next.js and NestJS backed by Prisma/Postgres, with independent isolated judging workers.
Version 0.3 adds a separate optional queue polling process. The trusted orchestrator reads submitted code and private tests and uses an external HTTPS Judge0 endpoint. Local builds run with this path disabled.

Account sessions span memberships. Invitation administration belongs to the active workspace owner. Use independent random management IDs, transactional deletes and coarse browser labels without storing full user agents.

The browser imports practice.js only as UI code. POST /library serves exercise metadata and personal progress. POST /exercise and /study read and write one personal record. Reference functions in apps/api/catalog.mjs stay server-side. Only the offline suite calls those functions. The teacher handoff copies public text into the existing challenge form.
