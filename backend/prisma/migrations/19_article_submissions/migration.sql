-- v27 → v28: articles sent in by any user for the publication. PDF or Word (.docx, no macros), kept private.
-- received → reviewing → (revision → received …) → accepted (later placed in an issue) | rejected. withdrawn: by the author.
CREATE TABLE "article_submissions" (
  "id"           BIGSERIAL PRIMARY KEY,
  "user_id"      BIGINT NOT NULL,
  "title_fa"     VARCHAR(300) NOT NULL,
  "authors"      VARCHAR(500) NOT NULL,
  "abstract_fa"  TEXT NOT NULL,
  "keywords"     VARCHAR(300),
  "file_url"     VARCHAR(500) NOT NULL,
  "file_name"    VARCHAR(200) NOT NULL,
  "file_size"    INTEGER NOT NULL,
  "status"       VARCHAR(20) NOT NULL DEFAULT 'received',
  "editor_note"  TEXT,
  "issue_id"     BIGINT,
  "reviewed_by"  BIGINT,
  "reviewed_at"  TIMESTAMPTZ(6),
  "created_at"   TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at"   TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "article_submissions_status_chk" CHECK ("status" IN ('received', 'reviewing', 'revision', 'accepted', 'rejected', 'withdrawn')),
  -- only an accepted article goes in an issue
  CONSTRAINT "article_submissions_issue_chk" CHECK ("issue_id" IS NULL OR "status" = 'accepted'),
  CONSTRAINT "fk_article_submissions_user_id" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
  CONSTRAINT "fk_article_submissions_issue_id" FOREIGN KEY ("issue_id") REFERENCES "publication_issues"("id") ON DELETE SET NULL ON UPDATE NO ACTION,
  CONSTRAINT "fk_article_submissions_reviewed_by" FOREIGN KEY ("reviewed_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION
);
CREATE INDEX "article_submissions_user_id_idx" ON "article_submissions"("user_id");
CREATE INDEX "article_submissions_status_idx" ON "article_submissions"("status", "created_at");
CREATE INDEX "article_submissions_issue_id_idx" ON "article_submissions"("issue_id");
CREATE INDEX "article_submissions_reviewed_by_idx" ON "article_submissions"("reviewed_by");

INSERT INTO permissions (perm_key, group_key, name_fa) VALUES
 ('articles.review', 'content', 'بررسی مقاله‌های ارسالی برای نشریه');
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.perm_key = 'articles.review'
 WHERE r.role_key IN ('super_admin', 'admin', 'content_editor');
