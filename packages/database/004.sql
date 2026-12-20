CREATE TABLE checks(task INTEGER PRIMARY KEY REFERENCES challenges,cases TEXT NOT NULL);
CREATE TABLE jobs(
 task INTEGER NOT NULL,student INTEGER NOT NULL,
 state TEXT NOT NULL DEFAULT 'queued', tries INTEGER DEFAULT 0,updated INTEGER NOT NULL,
 passed INTEGER, total INTEGER,
 PRIMARY KEY(task,student), FOREIGN KEY(task,student) REFERENCES solutions(task,student)
);
CREATE INDEX pending_jobs ON jobs(state,updated);
ALTER TABLE exams ADD COLUMN audience TEXT;
PRAGMA user_version=4;
