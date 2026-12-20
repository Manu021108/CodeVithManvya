ALTER TABLE questions ADD COLUMN previous INTEGER REFERENCES questions(id);
CREATE UNIQUE INDEX question_revision ON questions(previous);
ALTER TABLE exams ADD COLUMN opens INTEGER;
ALTER TABLE exams ADD COLUMN closes INTEGER;
CREATE TABLE challenges(
 id INTEGER PRIMARY KEY, o INTEGER NOT NULL REFERENCES org,
 title TEXT NOT NULL, prompt TEXT NOT NULL, starter TEXT NOT NULL,
 language TEXT NOT NULL, created INTEGER NOT NULL
);
CREATE TABLE solutions(
 task INTEGER REFERENCES challenges, student INTEGER REFERENCES users,
 source TEXT NOT NULL, revision INTEGER NOT NULL, saved INTEGER NOT NULL,
 submitted INTEGER, grade INTEGER CHECK(grade BETWEEN 0 AND 100),
 feedback TEXT, reviewer INTEGER REFERENCES users,
 PRIMARY KEY(task,student)
);
CREATE INDEX challenges_by_org ON challenges(o);
PRAGMA user_version=2;
