-- v30 → v31: an admin can shut an account out of course videos (a shared or resold account). Until the block is
-- lifted the account can't start a playback of a paid lesson or download lesson attachments; blocking also ends its
-- open playbacks. One row per blocked account; lifting the block deletes it (the audit log keeps the history).
CREATE TABLE "playback_blocks" (
  "user_id"    BIGINT PRIMARY KEY,
  "reason"     VARCHAR(300) NOT NULL,
  "blocked_by" BIGINT,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "fk_playback_blocks_user_id" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
  CONSTRAINT "fk_playback_blocks_blocked_by" FOREIGN KEY ("blocked_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION
);
CREATE INDEX "playback_blocks_blocked_by_idx" ON "playback_blocks"("blocked_by");
