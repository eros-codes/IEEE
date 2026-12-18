-- v29 → v30: lesson videos as encrypted HLS (VOD_DRIVER=hls). ffmpeg turns the uploaded MP4 into 360p/720p/1080p
-- segments encrypted with AES-128; the segments are public files (useless without the key), the key is kept here
-- (itself encrypted with PII_KEY) and the API gives it only to an open playback session. The playlists are kept
-- here too, so the API writes each viewer's copy with their own key link.
CREATE TABLE "hls_assets" (
  "id"          VARCHAR(16) PRIMARY KEY,
  "lesson_id"   BIGINT NOT NULL,
  "status"      VARCHAR(20) NOT NULL DEFAULT 'processing',
  -- the original MP4 in private storage, until the conversion is done
  "source_key"  VARCHAR(300),
  "key_enc"     VARCHAR(200) NOT NULL,
  "key_iv"      CHAR(32) NOT NULL,
  -- [{ name, height, width, bandwidth, playlist }]
  "renditions"  JSONB NOT NULL DEFAULT '[]',
  "duration_seconds" INTEGER,
  "error"       VARCHAR(500),
  "created_at"  TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "ready_at"    TIMESTAMPTZ(6),
  CONSTRAINT "hls_assets_status_chk" CHECK ("status" IN ('processing', 'ready', 'failed')),
  CONSTRAINT "fk_hls_assets_lesson_id" FOREIGN KEY ("lesson_id") REFERENCES "course_lessons"("id") ON DELETE CASCADE ON UPDATE NO ACTION
);
CREATE INDEX "hls_assets_lesson_id_idx" ON "hls_assets"("lesson_id");
CREATE INDEX "hls_assets_status_idx" ON "hls_assets"("status");
