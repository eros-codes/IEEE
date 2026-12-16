-- v24 → v25: pre-selling a course announced as «به‌زودی» (an admin's choice per course), with its publish date.
-- Buyers can't watch until it's published; until then they may ask for a full refund, and the instructors'
-- shares are held (their refund window starts on publishing).
ALTER TABLE "courses" ADD COLUMN "presale" BOOLEAN NOT NULL DEFAULT false;
-- the day it's promised for (shown on the page); required while pre-selling
ALTER TABLE "courses" ADD COLUMN "starts_on" DATE;
-- the one «it's late» SMS to buyers once that day has passed; cleared when the date is moved
ALTER TABLE "courses" ADD COLUMN "delay_notified_at" TIMESTAMPTZ(6);
ALTER TABLE "courses" ADD CONSTRAINT "courses_presale_chk" CHECK (NOT "presale" OR ("starts_on" IS NOT NULL AND "delivery" = 'video'));

-- a buyer asking for their money back before the course is published; finance refunds from the payments page
ALTER TABLE "enrollments" ADD COLUMN "refund_requested_at" TIMESTAMPTZ(6);
ALTER TABLE "enrollments" ADD COLUMN "refund_request_note" VARCHAR(500);
