CREATE TABLE IF NOT EXISTS practice_submissions(
 ticket TEXT PRIMARY KEY,o BIGINT NOT NULL,u BIGINT NOT NULL,slug TEXT NOT NULL,
 language TEXT NOT NULL,source TEXT NOT NULL,backend TEXT NOT NULL,suite TEXT NOT NULL,
 state TEXT NOT NULL CHECK(state IN ('queued','running','finished')),verdict TEXT,
 created BIGINT NOT NULL,ready BIGINT NOT NULL,tries BIGINT NOT NULL,finished BIGINT,
 FOREIGN KEY(o,u) REFERENCES member(o,u) ON DELETE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS practice_active ON practice_submissions(u) WHERE state IN ('queued','running');
CREATE INDEX IF NOT EXISTS practice_pending ON practice_submissions(backend,state,ready);
CREATE INDEX IF NOT EXISTS practice_latest ON practice_submissions(o,u,slug,created DESC);
