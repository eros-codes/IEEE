-- v12 → v13 (phase 4: courses, exams, instructor earnings, elections)

-- courses
ALTER TABLE courses ADD CONSTRAINT courses_status_chk CHECK (status IN ('draft', 'in_review', 'changes_requested', 'published', 'archived'));
ALTER TABLE courses ADD CONSTRAINT courses_level_chk CHECK (level IS NULL OR level IN ('beginner', 'intermediate', 'advanced'));
ALTER TABLE courses ADD CONSTRAINT courses_lang_chk CHECK (content_lang IN ('fa', 'en'));
ALTER TABLE courses ADD CONSTRAINT courses_price_chk CHECK (price >= 0 AND (member_price IS NULL OR (member_price >= 0 AND member_price <= price)) AND (list_price IS NULL OR list_price > price));
ALTER TABLE courses ADD CONSTRAINT courses_published_chk CHECK (status <> 'published' OR published_at IS NOT NULL);
ALTER TABLE course_instructors ADD CONSTRAINT instructor_share_chk CHECK (revenue_share_percent IS NULL OR revenue_share_percent BETWEEN 0 AND 100);
ALTER TABLE course_lessons ADD CONSTRAINT lesson_video_status_chk CHECK (video_status IN ('none', 'uploading', 'processing', 'ready', 'failed'));
ALTER TABLE course_lessons ADD CONSTRAINT lesson_video_ready_chk CHECK (video_status <> 'ready' OR video_asset_id IS NOT NULL);
ALTER TABLE course_lessons ADD COLUMN video_error VARCHAR(300);  -- why processing failed
ALTER TABLE lesson_progress ADD CONSTRAINT progress_numbers_chk CHECK (watched_seconds >= 0 AND last_position_seconds >= 0);
ALTER TABLE enrollments ADD CONSTRAINT enrollment_status_chk CHECK (status IN ('pending_payment', 'active', 'refunded'));
ALTER TABLE enrollments ADD CONSTRAINT enrollment_amount_chk CHECK (amount >= 0);

-- exams
ALTER TABLE exams ADD CONSTRAINT exam_numbers_chk CHECK (passing_score BETWEEN 1 AND 100 AND max_attempts >= 1 AND (time_limit_minutes IS NULL OR time_limit_minutes > 0) AND (questions_per_attempt IS NULL OR questions_per_attempt > 0));
ALTER TABLE exam_questions ADD CONSTRAINT question_type_chk CHECK (question_type IN ('single', 'multiple'));
ALTER TABLE exam_questions ADD CONSTRAINT question_points_chk CHECK (points > 0);
ALTER TABLE exam_attempts ADD CONSTRAINT attempt_score_chk CHECK (score_percent IS NULL OR score_percent BETWEEN 0 AND 100);
ALTER TABLE exam_attempts ADD CONSTRAINT attempt_graded_chk CHECK ((submitted_at IS NULL) = (score_percent IS NULL) AND (submitted_at IS NULL) = (passed IS NULL));

-- instructor money (Rials)
ALTER TABLE instructor_earnings ADD CONSTRAINT earning_status_chk CHECK (status IN ('pending', 'available', 'paid', 'reversed'));
ALTER TABLE instructor_earnings ADD CONSTRAINT earning_numbers_chk CHECK (sale_amount >= 0 AND amount >= 0 AND share_percent BETWEEN 0 AND 100);
ALTER TABLE instructor_earnings ADD CONSTRAINT earning_paid_chk CHECK (status <> 'paid' OR payout_id IS NOT NULL);
ALTER TABLE instructor_payouts ADD CONSTRAINT payout_status_chk CHECK (status IN ('draft', 'paid', 'cancelled'));
ALTER TABLE instructor_payouts ADD CONSTRAINT payout_amount_chk CHECK (amount > 0);
ALTER TABLE instructor_payouts ADD CONSTRAINT payout_paid_chk CHECK (status <> 'paid' OR (paid_at IS NOT NULL AND bank_reference IS NOT NULL));

-- elections
ALTER TABLE elections ADD CONSTRAINT election_status_chk CHECK (status IN ('draft', 'candidacy', 'voting', 'closed', 'published'));
ALTER TABLE elections ADD CONSTRAINT election_numbers_chk CHECK (seats > 0 AND max_choices BETWEEN 1 AND 50);
ALTER TABLE elections ADD CONSTRAINT election_window_chk CHECK (voting_ends_at > voting_starts_at
  AND (candidacy_opens_at IS NULL OR candidacy_closes_at IS NULL OR candidacy_closes_at > candidacy_opens_at)
  AND (candidacy_closes_at IS NULL OR candidacy_closes_at <= voting_starts_at));
ALTER TABLE election_candidates ADD CONSTRAINT candidate_status_chk CHECK (status IN ('pending', 'approved', 'rejected'));

-- secret ballot: a vote row must not be orderable back to its voter. Sequential ids leak the order people
-- voted in (election_voters.voted_at has the same order), so votes get random UUID keys.
ALTER TABLE election_votes DROP CONSTRAINT election_votes_pkey;
ALTER TABLE election_votes DROP COLUMN id;
ALTER TABLE election_votes ADD COLUMN id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY;
ALTER TABLE election_voters ALTER COLUMN voted_at SET DEFAULT date_trunc('day', NOW()); -- day only: no timing to match against

-- indexes (enrollments.user_id, lessons, earnings and vote counts already have theirs)
CREATE INDEX enrollments_payment_idx ON enrollments (payment_id) WHERE payment_id IS NOT NULL;
CREATE INDEX sections_course_idx ON course_sections (course_id, sort_order);
CREATE INDEX course_instructors_speaker_idx ON course_instructors (speaker_id);
CREATE UNIQUE INDEX certificates_one_per_course ON certificates (course_id, user_id) WHERE course_id IS NOT NULL AND revoked_at IS NULL;
