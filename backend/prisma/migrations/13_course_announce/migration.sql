-- v21 → v22: a course announced before it's published. The branch's recorded classes go on the site with their
-- page, syllabus and price before the videos are uploaded; a visitor taps «خبرم کن» and gets an SMS when the course
-- is published. Announcing is a flag beside the review status (draft → in_review → published), so a course in
-- review stays on the site as «به‌زودی». A course held in person (delivery 'in_person') never promises videos: its
-- list of interested people is the organizers' pre-registration list.
ALTER TABLE "courses" ADD COLUMN "announced_at" TIMESTAMPTZ(6);
ALTER TABLE "courses" ADD COLUMN "delivery" VARCHAR(10) NOT NULL DEFAULT 'video';
ALTER TABLE "courses" ADD CONSTRAINT "courses_delivery_chk" CHECK ("delivery" IN ('video', 'in_person'));

CREATE TABLE "course_waitlist" (
    "course_id" BIGINT NOT NULL,
    "user_id" BIGINT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    -- when the «published» SMS went out; null = still waiting
    "notified_at" TIMESTAMPTZ(6),

    CONSTRAINT "course_waitlist_pkey" PRIMARY KEY ("course_id", "user_id")
);
CREATE INDEX "course_waitlist_user_id_idx" ON "course_waitlist"("user_id");
ALTER TABLE "course_waitlist" ADD CONSTRAINT "fk_course_waitlist_course_id" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
ALTER TABLE "course_waitlist" ADD CONSTRAINT "fk_course_waitlist_user_id" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
