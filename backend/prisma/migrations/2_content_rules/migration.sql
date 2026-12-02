-- v10 → v11 (phase 2: content & public site)
-- 1) Value rules that until now lived only in column comments become CHECKs.
-- 2) Gallery photos are resized in a background queue: a row exists before its
--    medium/thumb files do, so it gets a status.
-- 3) Indexes for the public lists and the inbox.

-- posts & categories
ALTER TABLE post_categories ADD CONSTRAINT post_category_type_chk CHECK (post_type IN ('news', 'blog'));
ALTER TABLE posts ADD CONSTRAINT post_type_chk CHECK (post_type IN ('news', 'blog'));
ALTER TABLE posts ADD CONSTRAINT post_status_chk CHECK (status IN ('draft', 'scheduled', 'published'));
-- scheduled/published posts need a time; the public site shows them once published_at <= now()
ALTER TABLE posts ADD CONSTRAINT post_published_at_chk CHECK (status = 'draft' OR published_at IS NOT NULL);
ALTER TABLE posts ADD CONSTRAINT post_numbers_chk CHECK (view_count >= 0 AND (reading_minutes IS NULL OR reading_minutes > 0));

-- publications
ALTER TABLE publications ADD CONSTRAINT publication_type_chk CHECK (pub_type IN ('magazine', 'podcast'));
ALTER TABLE publication_issues ADD CONSTRAINT issue_numbers_chk CHECK (issue_number > 0 AND download_count >= 0 AND (page_count IS NULL OR page_count > 0));
ALTER TABLE podcast_episodes ADD CONSTRAINT episode_numbers_chk CHECK (episode_number > 0 AND play_count >= 0 AND (duration_seconds IS NULL OR duration_seconds > 0));

-- people & orgs
ALTER TABLE team_members ADD CONSTRAINT team_group_chk CHECK (team_group IN ('council', 'secretary'));
ALTER TABLE sponsors ADD CONSTRAINT sponsor_tier_chk CHECK (tier IS NULL OR tier IN ('gold', 'silver', 'bronze', 'partner', 'media'));

-- contact inbox
ALTER TABLE contact_messages ADD CONSTRAINT contact_type_chk CHECK (message_type IN ('contact', 'partnership'));
ALTER TABLE contact_messages ADD CONSTRAINT contact_status_chk CHECK (status IN ('new', 'in_progress', 'closed'));
ALTER TABLE contact_messages ADD CONSTRAINT contact_reach_chk CHECK (email IS NOT NULL OR phone IS NOT NULL);

-- gallery: async processing
ALTER TABLE gallery_photos ALTER COLUMN url_medium DROP NOT NULL;
ALTER TABLE gallery_photos ALTER COLUMN url_thumb DROP NOT NULL;
ALTER TABLE gallery_photos ADD COLUMN status VARCHAR(20) NOT NULL DEFAULT 'ready'; -- processing | ready | failed
ALTER TABLE gallery_photos ADD COLUMN error VARCHAR(300);                          -- why processing failed
ALTER TABLE gallery_photos ADD COLUMN created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE gallery_photos ADD CONSTRAINT photo_status_chk CHECK (status IN ('processing', 'ready', 'failed'));
ALTER TABLE gallery_photos ADD CONSTRAINT photo_ready_chk CHECK (status <> 'ready' OR (url_medium IS NOT NULL AND url_thumb IS NOT NULL));

-- indexes
CREATE INDEX post_tags_tag_idx ON post_tags (tag_id);
CREATE INDEX posts_category_idx ON posts (category_id);
CREATE INDEX posts_featured_idx ON posts (published_at DESC) WHERE is_featured;
CREATE INDEX contact_inbox_idx ON contact_messages (status, created_at DESC);
CREATE INDEX achievements_list_idx ON achievements (achieved_at DESC);
