-- v20 → v21: videos in gallery albums, in the same ordered list as the photos. An item is a photo (as before), an
-- MP4 kept in public storage (media_type 'video', video_url) or a video on Aparat (media_type 'aparat', aparat_hash).
-- A video's poster, if it has one, is in url_medium / url_thumb; url_original is only a photo's.
ALTER TABLE "gallery_photos" ADD COLUMN "media_type" VARCHAR(10) NOT NULL DEFAULT 'photo';
ALTER TABLE "gallery_photos" ADD COLUMN "video_url" VARCHAR(500);
ALTER TABLE "gallery_photos" ADD COLUMN "aparat_hash" VARCHAR(30);
ALTER TABLE "gallery_photos" ADD COLUMN "duration_seconds" INTEGER;
ALTER TABLE "gallery_photos" ALTER COLUMN "url_original" DROP NOT NULL;

ALTER TABLE "gallery_photos" ADD CONSTRAINT "gallery_media_type_chk" CHECK ("media_type" IN ('photo', 'video', 'aparat'));
-- each kind has exactly its own source
ALTER TABLE "gallery_photos" ADD CONSTRAINT "gallery_media_source_chk" CHECK (
    ("media_type" = 'photo' AND "url_original" IS NOT NULL AND "video_url" IS NULL AND "aparat_hash" IS NULL)
 OR ("media_type" = 'video' AND "video_url" IS NOT NULL AND "aparat_hash" IS NULL)
 OR ("media_type" = 'aparat' AND "aparat_hash" ~ '^[A-Za-z0-9]{3,30}$' AND "video_url" IS NULL)
);
-- "a ready item has its pictures" (02_content_rules) holds for photos; a video's poster is optional
ALTER TABLE "gallery_photos" DROP CONSTRAINT "photo_ready_chk";
ALTER TABLE "gallery_photos" ADD CONSTRAINT "photo_ready_chk" CHECK ("media_type" <> 'photo' OR "status" <> 'ready' OR ("url_medium" IS NOT NULL AND "url_thumb" IS NOT NULL));
ALTER TABLE "gallery_photos" ADD CONSTRAINT "gallery_duration_chk" CHECK ("duration_seconds" IS NULL OR "duration_seconds" >= 0);
