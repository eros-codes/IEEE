-- v28 → v29: one row per video playback (a "play" of a lesson by a signed-in viewer).
--  * one stream at a time per account: a student's new playback ends the ones still open (end_reason 'replaced');
--    the media links and the heartbeat are tied to the row, so the replaced player stops within seconds
--  * the id is printed in the player's watermark: a leaked recording leads back to the account, the time and the IP
--  * IP and browser of each playback, for spotting shared accounts (several devices/IPs a day)
CREATE TABLE "playback_sessions" (
  "id"              VARCHAR(16) PRIMARY KEY,
  "user_id"         BIGINT NOT NULL,
  "lesson_id"       BIGINT NOT NULL,
  "course_id"       BIGINT NOT NULL,
  "auth_session_id" BIGINT,
  -- counts toward one-stream-at-a-time (students); a course's own staff checking videos don't
  "limited"         BOOLEAN NOT NULL DEFAULT TRUE,
  "ip"              VARCHAR(45),
  "user_agent"      VARCHAR(300),
  "started_at"      TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "last_seen_at"    TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "ended_at"        TIMESTAMPTZ(6),
  "end_reason"      VARCHAR(20),
  CONSTRAINT "playback_sessions_end_chk" CHECK (("ended_at" IS NULL) = ("end_reason" IS NULL)),
  CONSTRAINT "playback_sessions_reason_chk" CHECK ("end_reason" IS NULL OR "end_reason" IN ('replaced', 'revoked')),
  CONSTRAINT "fk_playback_sessions_user_id" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
  CONSTRAINT "fk_playback_sessions_lesson_id" FOREIGN KEY ("lesson_id") REFERENCES "course_lessons"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
  CONSTRAINT "fk_playback_sessions_course_id" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE ON UPDATE NO ACTION
);
CREATE INDEX "playback_sessions_user_id_idx" ON "playback_sessions"("user_id", "started_at");
CREATE INDEX "playback_sessions_open_idx" ON "playback_sessions"("user_id") WHERE "ended_at" IS NULL;
CREATE INDEX "playback_sessions_lesson_id_idx" ON "playback_sessions"("lesson_id");
CREATE INDEX "playback_sessions_course_id_idx" ON "playback_sessions"("course_id");
CREATE INDEX "playback_sessions_started_at_idx" ON "playback_sessions"("started_at");
