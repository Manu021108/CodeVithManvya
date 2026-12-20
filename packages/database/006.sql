CREATE TABLE reference_programs(
 task INTEGER PRIMARY KEY REFERENCES challenges,
 source TEXT NOT NULL,
 state TEXT NOT NULL CHECK(state IN ('manual','queued','running','complete','failed')),
 tries INTEGER NOT NULL DEFAULT 0,
 updated INTEGER NOT NULL,
 passed INTEGER, total INTEGER
);
CREATE INDEX pending_references ON reference_programs(state,updated);
PRAGMA user_version=6;
