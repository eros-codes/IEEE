-- v13 → v14
-- 1) Exams: every question has exactly one right option. question_type goes; one answer per question.
-- 2) security_events: failed logins, lockouts, CSRF / permission failures … for lockout decisions and review.
-- 3) Instructor clawbacks: a refund after the share was paid out becomes a negative 'clawback' line
--    that is netted against the instructor's next payout.

-- 1) single-answer exams
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM exam_questions WHERE question_type <> 'single') THEN
    RAISE EXCEPTION 'multiple-answer questions exist; convert them before this migration';
  END IF;
END $$;
ALTER TABLE exam_questions DROP CONSTRAINT question_type_chk;
ALTER TABLE exam_questions DROP COLUMN question_type;
ALTER TABLE exam_answers DROP CONSTRAINT exam_answers_attempt_id_question_id_option_id_key;
ALTER TABLE exam_answers ADD CONSTRAINT exam_answers_one_per_question UNIQUE (attempt_id, question_id);
CREATE UNIQUE INDEX exam_options_one_correct ON exam_options (question_id) WHERE is_correct;

-- 2) security events
CREATE TABLE security_events (
  id BIGSERIAL PRIMARY KEY,
  event_type VARCHAR(40) NOT NULL,          -- login_failed | otp_failed | account_locked | ip_blocked | csrf_failed | origin_blocked | forbidden | refresh_invalid | admin_ip_blocked | password_changed
  user_id BIGINT REFERENCES users (id),
  target VARCHAR(255),                      -- phone / email that was tried (accounts that may not exist)
  ip VARCHAR(45),
  user_agent VARCHAR(300),
  path VARCHAR(300),
  details JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX security_events_type_time_idx ON security_events (event_type, created_at DESC);
CREATE INDEX security_events_target_idx ON security_events (target, created_at DESC) WHERE target IS NOT NULL;
CREATE INDEX security_events_ip_idx ON security_events (ip, created_at DESC);

-- 3) clawbacks
ALTER TABLE instructor_earnings ADD COLUMN kind VARCHAR(20) NOT NULL DEFAULT 'sale'; -- sale | clawback
ALTER TABLE instructor_earnings DROP CONSTRAINT earn_share_chk;
ALTER TABLE instructor_earnings DROP CONSTRAINT earning_numbers_chk;
ALTER TABLE instructor_earnings ADD CONSTRAINT earning_kind_chk CHECK (kind IN ('sale', 'clawback'));
ALTER TABLE instructor_earnings ADD CONSTRAINT earning_numbers_chk CHECK (sale_amount >= 0 AND share_percent BETWEEN 0 AND 100 AND ((kind = 'sale' AND amount >= 0) OR (kind = 'clawback' AND amount <= 0)));
ALTER TABLE instructor_earnings DROP CONSTRAINT instructor_earnings_enrollment_id_speaker_id_key;
ALTER TABLE instructor_earnings ADD CONSTRAINT instructor_earnings_enrollment_speaker_kind_key UNIQUE (enrollment_id, speaker_id, kind);

-- 4) permissions for the security log; a role for organisers of their own events (events.manage_own had no role)
INSERT INTO permissions (perm_key, group_key, name_fa) VALUES
 ('security.view',   'security', 'مشاهدهٔ رخدادهای امنیتی (ورودهای ناموفق، قفل‌ها)'),
 ('security.manage', 'security', 'باز کردن قفل حساب یا IP');
INSERT INTO roles (role_key, name_fa, name_en, description_fa, is_system) VALUES
 ('event_organizer', 'برگزارکنندهٔ رویداد', 'Event organizer', 'فقط رویدادهایی که مسئولش است: ویرایش، ثبت‌نام‌ها و اسکن بلیت', TRUE);
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON (
     (r.role_key = 'super_admin'     AND p.perm_key IN ('security.view', 'security.manage'))
  OR (r.role_key = 'admin'           AND p.perm_key IN ('security.view'))
  OR (r.role_key = 'event_organizer' AND p.perm_key IN ('events.manage_own', 'events.checkin'))
);
