ALTER TABLE member ADD COLUMN suspended INTEGER NOT NULL DEFAULT 0 CHECK(suspended IN (0,1));
CREATE INDEX session_expiry ON sessions(expires);
CREATE INDEX audit_tenant ON audit(o,stamp DESC);
CREATE INDEX exam_org ON exams(o);
CREATE INDEX question_org ON questions(o);
CREATE INDEX member_user ON member(u);
CREATE INDEX attempts_expiry ON attempts(deadline) WHERE score IS NULL;
PRAGMA user_version=3;
