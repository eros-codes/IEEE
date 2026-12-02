-- =====================================================================
-- IEEE Iran Section — University of Tabriz Student Branch
-- Website database schema v14 (PostgreSQL) — v10: identity numbers encrypted · v11: content CHECKs, async gallery · v12: events/payments CHECKs · v13: courses/exams/earnings/elections CHECKs, secret-ballot UUIDs · v14: single-answer exams, instructor clawbacks, security_events
--
-- One file: tables, foreign keys, CHECK constraints and indexes.
-- Run directly on PostgreSQL, or import into ERD Studio / DrawSQL
-- (DrawSQL may ignore the CHECK/INDEX part at the end; that's fine).
--
-- Conventions
--   * Bilingual text: <field>_fa (required) + <field>_en (optional).
--   * Money: BIGINT, in Rials.
--   * Time: TIMESTAMPTZ everywhere (store UTC, show Jalali on the front).
--   * Slugs: English/latin only (clean links in Telegram/LinkedIn).
--   * Enum-like columns are VARCHAR; allowed values are in the comment.
--   * Phase tags: [v1] content + free registration, [v1.1] payments,
--     [v2] video courses & exams.
-- =====================================================================


-- ===================== Users & auth [v1] =====================

CREATE TABLE users (
  id BIGSERIAL PRIMARY KEY,
  phone VARCHAR(20) NOT NULL UNIQUE,        -- login with SMS OTP
  phone_verified_at TIMESTAMPTZ,
  email VARCHAR(255) NOT NULL UNIQUE,       -- required; verified by OTP (email_verified_at)
  email_verified_at TIMESTAMPTZ,
  password_hash VARCHAR(255),               -- NULL for OTP-only users
  first_name_fa VARCHAR(100) NOT NULL,
  last_name_fa VARCHAR(100) NOT NULL,
  first_name_en VARCHAR(100),               -- needed for English certificates
  last_name_en VARCHAR(100),
  national_code_enc VARCHAR(255),           -- کد ملی, AES-256-GCM by the app (key: PII_KEY in env)
  national_code_hash CHAR(64) UNIQUE,       -- HMAC-SHA256 of the code: uniqueness + exact lookup
  foreign_id_enc VARCHAR(255),              -- non-Iranian students (شماره اتباع / passport), encrypted
  foreign_id_hash CHAR(64) UNIQUE,          -- HMAC-SHA256 of the uppercased ID
  birth_date DATE,                          -- stored Gregorian, shown Jalali
  avatar_url VARCHAR(500),
  preferred_lang VARCHAR(2) NOT NULL DEFAULT 'fa', -- fa | en
  profile_completed_at TIMESTAMPTZ,         -- NULL until education + residence are filled
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ===================== Roles & permissions (RBAC) [v1] =====================
-- A user can hold several roles (e.g. a student who is also an instructor).
-- Permissions are checked in Nest guards: @RequirePermission('courses.upload_video').
-- Ownership ("only MY courses / MY event") is checked on top of the permission:
--   courses: course_instructors -> speakers.user_id = current user
--   events : event_staff.user_id = current user

CREATE TABLE roles (
  id BIGSERIAL PRIMARY KEY,
  role_key VARCHAR(40) NOT NULL UNIQUE,     -- super_admin | admin | instructor | content_editor | event_manager | finance | checkin_staff
  name_fa VARCHAR(100) NOT NULL,
  name_en VARCHAR(100),
  description_fa VARCHAR(300),
  is_system BOOLEAN NOT NULL DEFAULT FALSE  -- system roles cannot be deleted
);

CREATE TABLE permissions (
  id BIGSERIAL PRIMARY KEY,
  perm_key VARCHAR(60) NOT NULL UNIQUE,     -- e.g. courses.manage_own
  group_key VARCHAR(30) NOT NULL,           -- members | events | courses | content | elections | finance | certificates | settings | users
  name_fa VARCHAR(200) NOT NULL
);

CREATE TABLE role_permissions (
  id BIGSERIAL PRIMARY KEY,
  role_id BIGINT NOT NULL,
  permission_id BIGINT NOT NULL,
  UNIQUE (role_id, permission_id)
);

CREATE TABLE user_roles (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL,
  role_id BIGINT NOT NULL,
  granted_by BIGINT,
  granted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ,                   -- e.g. council members until end of term
  UNIQUE (user_id, role_id)
);

-- Admin creates an instructor before they have an account:
-- an SMS invite; on first OTP login with that phone, the instructor role is granted.
CREATE TABLE staff_invites (
  id BIGSERIAL PRIMARY KEY,
  phone VARCHAR(20) NOT NULL,
  full_name_fa VARCHAR(200) NOT NULL,
  role_id BIGINT NOT NULL,
  speaker_id BIGINT,                        -- instructor profile prepared by the admin
  token_hash VARCHAR(255) NOT NULL UNIQUE,
  invited_by BIGINT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  accepted_at TIMESTAMPTZ,
  accepted_user_id BIGINT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Who changed what (approvals, role grants, publishing, refunds, revokes...)
CREATE TABLE audit_logs (
  id BIGSERIAL PRIMARY KEY,
  actor_id BIGINT,
  action VARCHAR(60) NOT NULL,              -- e.g. membership.approve, course.publish, certificate.revoke
  entity_type VARCHAR(40) NOT NULL,         -- table name
  entity_id BIGINT,
  details JSONB,
  ip VARCHAR(45),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ===================== Profile: education & residence [v1] =====================
-- Filled by the sign-up form. One row per user in each table.

CREATE TABLE user_education (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL UNIQUE,
  student_status VARCHAR(20) NOT NULL,      -- tabriz | other_university | not_student
  -- tabriz: faculty_id + major_id (from faculty_majors)
  -- other_university: university_name + faculty_name typed, major_id from the full list
  university_name VARCHAR(200),             -- only for other_university
  faculty_id BIGINT,                        -- only for tabriz
  faculty_name VARCHAR(200),                -- only for other_university (typed)
  major_id BIGINT,
  specialization_id BIGINT,                 -- گرایش, e.g. مخابرات / الکترونیک / قدرت / کنترل / بدون گرایش
  degree_level VARCHAR(20),                 -- associate | bachelor | master | phd  (students)
  student_id VARCHAR(30),                   -- کد دانشجویی
  entry_year INTEGER,                       -- Jalali, e.g. 1403
  last_degree VARCHAR(20),                  -- not_student only: diploma | associate | bachelor | master | phd
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE user_residence (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL UNIQUE,
  province_id BIGINT NOT NULL,
  city_id BIGINT NOT NULL,
  residency VARCHAR(20),                    -- students only: native | non_native  (بومی / غیربومی)
  address TEXT,                             -- native students + non-students
  postal_code VARCHAR(10),                  -- 10 digits
  dormitory_id BIGINT,                      -- non_native: فجر / ولیعصر / شهدا ...
  dormitory_other VARCHAR(200),             -- non_native: "سایر" typed by hand
  po_box VARCHAR(20),                       -- non_native: کد صندوق پستی (instead of postal code)
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ===================== Reference data (seeded, admin-editable) [v1] =====================

CREATE TABLE provinces (
  id BIGSERIAL PRIMARY KEY,
  name_fa VARCHAR(100) NOT NULL UNIQUE,
  name_en VARCHAR(100),
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE cities (
  id BIGSERIAL PRIMARY KEY,
  province_id BIGINT NOT NULL,
  name_fa VARCHAR(100) NOT NULL,
  name_en VARCHAR(100),
  UNIQUE (province_id, name_fa)
);

-- Faculties of the University of Tabriz
CREATE TABLE faculties (
  id BIGSERIAL PRIMARY KEY,
  name_fa VARCHAR(200) NOT NULL UNIQUE,
  name_en VARCHAR(200),
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE
);

-- All university majors (used directly for other universities)
CREATE TABLE majors (
  id BIGSERIAL PRIMARY KEY,
  name_fa VARCHAR(200) NOT NULL UNIQUE,
  name_en VARCHAR(200),
  is_active BOOLEAN NOT NULL DEFAULT TRUE
);

-- Which majors each Tabriz faculty offers
CREATE TABLE faculty_majors (
  id BIGSERIAL PRIMARY KEY,
  faculty_id BIGINT NOT NULL,
  major_id BIGINT NOT NULL,
  UNIQUE (faculty_id, major_id)
);

-- گرایش per major (any major can have them, not only electrical)
CREATE TABLE specializations (
  id BIGSERIAL PRIMARY KEY,
  major_id BIGINT NOT NULL,
  name_fa VARCHAR(200) NOT NULL,            -- includes a "بدون گرایش" row
  name_en VARCHAR(200),
  sort_order INTEGER NOT NULL DEFAULT 0,
  UNIQUE (major_id, name_fa)
);

-- Tabriz dormitories (فجر، ولیعصر، شهدا، ...)
CREATE TABLE dormitories (
  id BIGSERIAL PRIMARY KEY,
  name_fa VARCHAR(200) NOT NULL UNIQUE,
  name_en VARCHAR(200),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE otp_codes (
  id BIGSERIAL PRIMARY KEY,
  target VARCHAR(255) NOT NULL,             -- phone number or email
  channel VARCHAR(10) NOT NULL,             -- sms | email
  purpose VARCHAR(20) NOT NULL,             -- login | verify | reset_password
  code_hash VARCHAR(255) NOT NULL,          -- never store the plain code
  attempts INTEGER NOT NULL DEFAULT 0,
  expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE auth_sessions (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL,
  refresh_token_hash VARCHAR(255) NOT NULL UNIQUE,
  user_agent VARCHAR(500),
  ip VARCHAR(45),
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);


-- ===================== Branch membership [v1] =====================
-- Free. User submits a request, an admin approves it. No expiry.

CREATE TABLE memberships (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL UNIQUE,
  status VARCHAR(20) NOT NULL DEFAULT 'pending', -- pending | approved | rejected
  ieee_member_number VARCHAR(30),           -- optional global IEEE number
  applicant_note TEXT,                      -- "why do you want to join"
  terms_accepted_at TIMESTAMPTZ,  -- v8: when the applicant accepted the statute
  interests VARCHAR(500),                   -- comma-separated interest areas
  admin_note TEXT,
  reviewed_by BIGINT,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);


-- ===================== Team (central council + secretaries) [v1] =====================
-- Only the current team; previous terms are not archived.

CREATE TABLE team_members (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT,                           -- optional link to an account
  full_name_fa VARCHAR(200) NOT NULL,
  full_name_en VARCHAR(200),
  team_group VARCHAR(20) NOT NULL,          -- council | secretary
  position_fa VARCHAR(150) NOT NULL,        -- e.g. رئیس، دبیر آموزش
  position_en VARCHAR(150),
  committee_fa VARCHAR(100),
  committee_en VARCHAR(100),
  bio_fa TEXT,
  bio_en TEXT,
  photo_url VARCHAR(500),
  email VARCHAR(255),
  linkedin_url VARCHAR(500),
  github_url VARCHAR(500),
  sort_order INTEGER NOT NULL DEFAULT 0
);


-- ===================== Speakers / instructors (shared) [v1] =====================
-- Used by both events (speakers, judges, mentors) and courses (instructors).

CREATE TABLE speakers (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT,
  full_name_fa VARCHAR(200) NOT NULL,
  full_name_en VARCHAR(200),
  headline_fa VARCHAR(200),                 -- e.g. "دکترای مخابرات، دانشگاه تبریز"
  headline_en VARCHAR(200),
  bio_fa TEXT,
  bio_en TEXT,
  photo_url VARCHAR(500),
  linkedin_url VARCHAR(500),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  payout_iban_encrypted VARCHAR(255),       -- شبا for payouts; AES-encrypted in Nest, show only last 4
  payout_holder_name VARCHAR(200),
  created_by BIGINT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);


-- ===================== Posts: news + blog [v1] =====================
-- One table for both "خبرنامه" and "وبلاگ"; type separates them.

CREATE TABLE post_categories (
  id BIGSERIAL PRIMARY KEY,
  post_type VARCHAR(10) NOT NULL,           -- news | blog
  slug VARCHAR(100) NOT NULL UNIQUE,
  name_fa VARCHAR(100) NOT NULL,
  name_en VARCHAR(100)
);

CREATE TABLE posts (
  id BIGSERIAL PRIMARY KEY,
  post_type VARCHAR(10) NOT NULL,           -- news | blog
  slug VARCHAR(300) NOT NULL UNIQUE,
  title_fa VARCHAR(300) NOT NULL,
  title_en VARCHAR(300),
  summary_fa VARCHAR(500),
  summary_en VARCHAR(500),
  body_fa TEXT NOT NULL,                    -- rich text (HTML or editor JSON)
  body_en TEXT,
  cover_url VARCHAR(500),
  category_id BIGINT,
  author_id BIGINT NOT NULL,
  related_event_id BIGINT,                  -- e.g. a news item about an event
  is_featured BOOLEAN NOT NULL DEFAULT FALSE,
  reading_minutes INTEGER,
  view_count INTEGER NOT NULL DEFAULT 0,
  status VARCHAR(20) NOT NULL DEFAULT 'draft', -- draft | scheduled | published
  published_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE tags (
  id BIGSERIAL PRIMARY KEY,
  slug VARCHAR(100) NOT NULL UNIQUE,
  name_fa VARCHAR(100) NOT NULL,
  name_en VARCHAR(100)
);

CREATE TABLE post_tags (
  id BIGSERIAL PRIMARY KEY,
  post_id BIGINT NOT NULL,
  tag_id BIGINT NOT NULL,
  UNIQUE (post_id, tag_id)
);


-- ===================== Events [v1] =====================
-- Everything in person or live online: workshops, multi-session classes,
-- conferences, competitions, visits. Status upcoming/ongoing/past is
-- computed from starts_at / ends_at, not stored.

CREATE TABLE events (
  id BIGSERIAL PRIMARY KEY,
  slug VARCHAR(300) NOT NULL UNIQUE,
  event_type VARCHAR(30) NOT NULL,          -- workshop | class | conference | competition | webinar | visit | other
  title_fa VARCHAR(300) NOT NULL,
  title_en VARCHAR(300),
  summary_fa VARCHAR(500),
  summary_en VARCHAR(500),
  level VARCHAR(20),  -- v8: beginner | intermediate | advanced (NULL = not shown)
  outcomes_fa TEXT,  -- v8: "what you will learn", one item per line
  outcomes_en TEXT,
  description_fa TEXT,
  description_en TEXT,
  cover_url VARCHAR(500),
  venue_fa VARCHAR(300),                    -- default venue; sessions may override
  venue_en VARCHAR(300),
  is_online BOOLEAN NOT NULL DEFAULT FALSE,
  online_link VARCHAR(500),                 -- shown only to confirmed registrants
  starts_at TIMESTAMPTZ NOT NULL,           -- = first session start (kept in sync)
  ends_at TIMESTAMPTZ NOT NULL,             -- = last session end
  registration_opens_at TIMESTAMPTZ,
  registration_closes_at TIMESTAMPTZ,
  submissions_close_at TIMESTAMPTZ,  -- v8: call for posters/abstracts; NULL = no call
  capacity INTEGER,                         -- NULL = unlimited
  has_waitlist BOOLEAN NOT NULL DEFAULT FALSE,
  price BIGINT NOT NULL DEFAULT 0,          -- [v1.1] paid events
  member_price BIGINT,
  is_team_based BOOLEAN NOT NULL DEFAULT FALSE, -- competitions
  min_team_size INTEGER,
  max_team_size INTEGER,
  has_certificate BOOLEAN NOT NULL DEFAULT FALSE,
  certificate_min_attendance INTEGER,       -- % of sessions attended to earn certificate
  is_featured BOOLEAN NOT NULL DEFAULT FALSE,
  status VARCHAR(20) NOT NULL DEFAULT 'draft', -- draft | published | cancelled
  created_by BIGINT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE event_sessions (
  id BIGSERIAL PRIMARY KEY,
  event_id BIGINT NOT NULL,
  title_fa VARCHAR(300),                    -- e.g. "جلسه ۳: کار با فایل"
  title_en VARCHAR(300),
  session_type VARCHAR(20) NOT NULL DEFAULT 'session',  -- v8: session | talk | panel | workshop | break | ceremony
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ NOT NULL,
  venue_fa VARCHAR(300),                    -- NULL = use event venue
  venue_en VARCHAR(300),
  online_link VARCHAR(500),
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE event_speakers (
  id BIGSERIAL PRIMARY KEY,
  event_id BIGINT NOT NULL,
  speaker_id BIGINT NOT NULL,
  session_id BIGINT,                        -- optional: speaker of one session only
  role VARCHAR(20) NOT NULL DEFAULT 'speaker', -- speaker | instructor | judge | mentor | host
  sort_order INTEGER NOT NULL DEFAULT 0,
  UNIQUE (event_id, speaker_id, role)
);

-- People who run a specific event (organiser, door check-in volunteers)
CREATE TABLE event_staff (
  id BIGSERIAL PRIMARY KEY,
  event_id BIGINT NOT NULL,
  user_id BIGINT NOT NULL,
  staff_role VARCHAR(20) NOT NULL,          -- manager | checkin
  UNIQUE (event_id, user_id)
);

-- Custom registration form per event (skill level, T-shirt size, resume...)
CREATE TABLE event_form_fields (
  id BIGSERIAL PRIMARY KEY,
  event_id BIGINT NOT NULL,
  label_fa VARCHAR(300) NOT NULL,
  label_en VARCHAR(300),
  field_type VARCHAR(20) NOT NULL,          -- text | textarea | number | select | multiselect | checkbox | file
  options TEXT,                             -- JSON array for select types
  is_required BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INTEGER NOT NULL DEFAULT 0
);

-- Teams for team-based competitions
CREATE TABLE event_teams (
  id BIGSERIAL PRIMARY KEY,
  event_id BIGINT NOT NULL,
  name VARCHAR(150) NOT NULL,
  leader_user_id BIGINT NOT NULL,
  invite_code VARCHAR(20) NOT NULL UNIQUE,  -- teammates join with this code
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (event_id, name)
);

CREATE TABLE event_registrations (
  id BIGSERIAL PRIMARY KEY,
  event_id BIGINT NOT NULL,
  user_id BIGINT NOT NULL,
  team_id BIGINT,
  status VARCHAR(20) NOT NULL DEFAULT 'confirmed', -- pending_payment | confirmed | waitlisted | cancelled
  hold_expires_at TIMESTAMPTZ,              -- seat held until payment finishes
  amount BIGINT NOT NULL DEFAULT 0,         -- final price snapshot after discount
  discount_code_id BIGINT,
  payment_id BIGINT,
  checkin_code VARCHAR(40) UNIQUE,          -- encoded in the QR ticket
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  cancelled_at TIMESTAMPTZ,
  UNIQUE (event_id, user_id)                -- re-registering reactivates the row
);

CREATE TABLE registration_answers (
  id BIGSERIAL PRIMARY KEY,
  registration_id BIGINT NOT NULL,
  field_id BIGINT NOT NULL,
  value TEXT,                               -- text, JSON array, or file URL
  UNIQUE (registration_id, field_id)
);

-- Attendance per session (QR scan at the door) -> certificate eligibility
CREATE TABLE session_attendance (
  id BIGSERIAL PRIMARY KEY,
  session_id BIGINT NOT NULL,
  registration_id BIGINT NOT NULL,
  checked_in_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  checked_in_by BIGINT,
  UNIQUE (session_id, registration_id)
);

-- Competition results: one row per team (or solo entrant) per round. [v8]
-- Rank is computed when reading (score DESC, best_time_ms ASC); live board shows the latest round.
CREATE TABLE competition_scores (
  id BIGSERIAL PRIMARY KEY,
  event_id BIGINT NOT NULL,
  team_id BIGINT,                           -- team events
  registration_id BIGINT,                   -- solo events
  round_no INTEGER NOT NULL,
  round_label_fa VARCHAR(100),              -- e.g. «مقدماتی · راند ۲»
  score INTEGER NOT NULL DEFAULT 0,
  best_time_ms INTEGER,
  is_disqualified BOOLEAN NOT NULL DEFAULT FALSE,
  note VARCHAR(300),
  recorded_by BIGINT,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Call for posters / abstracts (conference). [v8]
CREATE TABLE event_submissions (
  id BIGSERIAL PRIMARY KEY,
  event_id BIGINT NOT NULL,
  user_id BIGINT NOT NULL,
  title VARCHAR(300) NOT NULL,
  authors VARCHAR(500),
  abstract TEXT NOT NULL,
  file_url VARCHAR(500),
  status VARCHAR(20) NOT NULL DEFAULT 'submitted', -- submitted | accepted | rejected | withdrawn
  review_note VARCHAR(500),
  reviewed_by BIGINT,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);



-- ===================== Video courses [v2] =====================
-- Courses are video-only. Anything in person is an event.

CREATE TABLE courses (
  id BIGSERIAL PRIMARY KEY,
  slug VARCHAR(300) NOT NULL UNIQUE,
  title_fa VARCHAR(300) NOT NULL,
  title_en VARCHAR(300),
  summary_fa VARCHAR(500),                  -- card text on landing
  summary_en VARCHAR(500),
  description_fa TEXT,
  description_en TEXT,
  prerequisites_fa TEXT,
  prerequisites_en TEXT,
  outcomes_fa TEXT,  -- v8: "what you will learn", one item per line
  outcomes_en TEXT,
  cover_url VARCHAR(500),
  trailer_asset_id VARCHAR(100),            -- free intro video in the VOD service
  level VARCHAR(20),                        -- beginner | intermediate | advanced
  content_lang VARCHAR(2) NOT NULL DEFAULT 'fa', -- fa | en
  price BIGINT NOT NULL DEFAULT 0,
  list_price BIGINT,  -- v8: struck-through "was" price; NULL = none
  member_price BIGINT,
  has_certificate BOOLEAN NOT NULL DEFAULT TRUE,
  is_featured BOOLEAN NOT NULL DEFAULT FALSE, -- show on landing
  status VARCHAR(20) NOT NULL DEFAULT 'draft', -- draft | in_review | changes_requested | published | archived
  review_note TEXT,                         -- admin's note when requesting changes
  submitted_at TIMESTAMPTZ,                 -- instructor sent it for review
  reviewed_by BIGINT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  published_at TIMESTAMPTZ,
  created_by BIGINT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE course_instructors (
  id BIGSERIAL PRIMARY KEY,
  course_id BIGINT NOT NULL,
  speaker_id BIGINT NOT NULL,
  can_edit BOOLEAN NOT NULL DEFAULT TRUE,   -- may edit content & upload videos (vs. listed only)
  revenue_share_percent INTEGER,            -- optional, for paying instructors
  sort_order INTEGER NOT NULL DEFAULT 0,
  UNIQUE (course_id, speaker_id)
);

CREATE TABLE course_sections (
  id BIGSERIAL PRIMARY KEY,
  course_id BIGINT NOT NULL,
  title_fa VARCHAR(300) NOT NULL,
  title_en VARCHAR(300),
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE course_lessons (
  id BIGSERIAL PRIMARY KEY,
  section_id BIGINT NOT NULL,
  title_fa VARCHAR(300) NOT NULL,
  title_en VARCHAR(300),
  description_fa TEXT,
  description_en TEXT,
  video_asset_id VARCHAR(100),              -- id in ArvanCloud VOD
  video_status VARCHAR(20) NOT NULL DEFAULT 'none', -- none | uploading | processing | ready | failed
  uploaded_by BIGINT,
  uploaded_at TIMESTAMPTZ,
  duration_seconds INTEGER,
  is_free_preview BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  video_error VARCHAR(300)                  -- v13: why processing failed
);

CREATE TABLE lesson_attachments (
  id BIGSERIAL PRIMARY KEY,
  lesson_id BIGINT NOT NULL,
  title VARCHAR(300) NOT NULL,
  file_url VARCHAR(500) NOT NULL,           -- slides, code, datasets
  size_bytes BIGINT
);

CREATE TABLE enrollments (
  id BIGSERIAL PRIMARY KEY,
  course_id BIGINT NOT NULL,
  user_id BIGINT NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'active', -- pending_payment | active | refunded
  amount BIGINT NOT NULL DEFAULT 0,         -- price snapshot after discount
  discount_code_id BIGINT,
  payment_id BIGINT,
  enrolled_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  videos_completed_at TIMESTAMPTZ,          -- all lessons watched
  completed_at TIMESTAMPTZ,                 -- videos done + final exam passed
  UNIQUE (course_id, user_id)
);

CREATE TABLE lesson_progress (
  id BIGSERIAL PRIMARY KEY,
  enrollment_id BIGINT NOT NULL,
  lesson_id BIGINT NOT NULL,
  watched_seconds INTEGER NOT NULL DEFAULT 0,
  last_position_seconds INTEGER NOT NULL DEFAULT 0, -- resume point
  completed_at TIMESTAMPTZ,                 -- e.g. when watched >= 90%
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (enrollment_id, lesson_id)
);


-- ===================== Final exams [v2] =====================
-- Certificate = all videos completed + final exam passed.

CREATE TABLE exams (
  id BIGSERIAL PRIMARY KEY,
  course_id BIGINT NOT NULL UNIQUE,         -- one final exam per course
  title_fa VARCHAR(300) NOT NULL,
  title_en VARCHAR(300),
  instructions_fa TEXT,
  instructions_en TEXT,
  passing_score INTEGER NOT NULL DEFAULT 70, -- percent
  time_limit_minutes INTEGER,
  max_attempts INTEGER NOT NULL DEFAULT 3,
  questions_per_attempt INTEGER,            -- NULL = all questions; else random subset
  shuffle_options BOOLEAN NOT NULL DEFAULT TRUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE exam_questions (
  id BIGSERIAL PRIMARY KEY,
  exam_id BIGINT NOT NULL,
  body_fa TEXT NOT NULL,                    -- v14: every question is single-answer (exactly one is_correct option)
  body_en TEXT,
  explanation_fa TEXT,  -- v8: shown after the attempt is submitted
  explanation_en TEXT,
  image_url VARCHAR(500),                   -- circuits, diagrams
  points INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE exam_options (
  id BIGSERIAL PRIMARY KEY,
  question_id BIGINT NOT NULL,
  body_fa TEXT NOT NULL,
  body_en TEXT,
  is_correct BOOLEAN NOT NULL DEFAULT FALSE, -- never sent to the client; one per question (exam_options_one_correct)
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE exam_attempts (
  id BIGSERIAL PRIMARY KEY,
  exam_id BIGINT NOT NULL,
  enrollment_id BIGINT NOT NULL,
  attempt_number INTEGER NOT NULL,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deadline_at TIMESTAMPTZ,                  -- started_at + time limit
  submitted_at TIMESTAMPTZ,
  score_percent INTEGER,
  passed BOOLEAN,
  UNIQUE (enrollment_id, attempt_number)
);

-- Which questions were drawn for this attempt (random subset support)
CREATE TABLE exam_attempt_questions (
  id BIGSERIAL PRIMARY KEY,
  attempt_id BIGINT NOT NULL,
  question_id BIGINT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  UNIQUE (attempt_id, question_id)
);

CREATE TABLE exam_answers (
  id BIGSERIAL PRIMARY KEY,
  attempt_id BIGINT NOT NULL,
  question_id BIGINT NOT NULL,
  option_id BIGINT NOT NULL,
  CONSTRAINT exam_answers_one_per_question UNIQUE (attempt_id, question_id) -- v14: one pick per question
);


-- ===================== Payments & discounts [v1.1] =====================

CREATE TABLE discount_codes (
  id BIGSERIAL PRIMARY KEY,
  code VARCHAR(40) NOT NULL UNIQUE,
  percent_off INTEGER,                      -- one of percent_off / amount_off
  amount_off BIGINT,
  applies_to VARCHAR(20) NOT NULL DEFAULT 'all', -- all | events | courses | one_event | one_course
  event_id BIGINT,
  course_id BIGINT,
  members_only BOOLEAN NOT NULL DEFAULT FALSE,
  max_uses INTEGER,
  used_count INTEGER NOT NULL DEFAULT 0,
  valid_from TIMESTAMPTZ,
  valid_until TIMESTAMPTZ,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE payments (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL,
  amount BIGINT NOT NULL,                   -- Rials
  purpose VARCHAR(20) NOT NULL,             -- event | course
  gateway VARCHAR(30) NOT NULL DEFAULT 'zarinpal',
  authority VARCHAR(100) UNIQUE,            -- gateway request id
  ref_id VARCHAR(100),                      -- gateway receipt id after verify
  status VARCHAR(20) NOT NULL DEFAULT 'pending', -- pending | paid | failed | refunded
  failure_reason VARCHAR(300),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  paid_at TIMESTAMPTZ,
  refunded_at TIMESTAMPTZ,  -- v8
  refunded_by BIGINT,
  card_pan_masked VARCHAR(20),  -- v12: masked card from the gateway's verify response
  fee BIGINT                    -- v12: gateway fee
);


-- ===================== Instructor earnings & payouts [v2] =====================
-- One earning row per paid enrollment and instructor. The share % is copied
-- at sale time, so changing course_instructors later never rewrites history.
-- available_at = paid_at + refund window (e.g. 14 days); a refund sets status = reversed.
-- v14: a refund AFTER the share was paid out adds a second row, kind = clawback, with a negative amount;
-- the next payout of that instructor nets it off.

CREATE TABLE instructor_earnings (
  id BIGSERIAL PRIMARY KEY,
  speaker_id BIGINT NOT NULL,
  course_id BIGINT NOT NULL,
  enrollment_id BIGINT NOT NULL,
  payment_id BIGINT NOT NULL,
  sale_amount BIGINT NOT NULL,              -- what the student actually paid (after discount), Rials
  share_percent INTEGER NOT NULL,           -- snapshot of course_instructors.revenue_share_percent
  amount BIGINT NOT NULL,                   -- sale_amount * share_percent / 100
  status VARCHAR(20) NOT NULL DEFAULT 'pending', -- pending | available | paid | reversed
  available_at TIMESTAMPTZ NOT NULL,
  payout_id BIGINT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  kind VARCHAR(20) NOT NULL DEFAULT 'sale', -- v14: sale | clawback
  CONSTRAINT instructor_earnings_enrollment_speaker_kind_key UNIQUE (enrollment_id, speaker_id, kind)
);

CREATE TABLE instructor_payouts (
  id BIGSERIAL PRIMARY KEY,
  speaker_id BIGINT NOT NULL,
  amount BIGINT NOT NULL,
  period_from DATE,
  period_to DATE,
  status VARCHAR(20) NOT NULL DEFAULT 'draft', -- draft | paid | cancelled
  bank_reference VARCHAR(100),              -- transfer tracking number
  note VARCHAR(300),
  created_by BIGINT NOT NULL,
  paid_by BIGINT,
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ===================== Certificates [v1 events / v2 courses] =====================

-- Layout of the printed certificate (the branch's navy/gold template):
--   title by cert_type (Attendance / Completion), course or event title, recipient name,
--   "85 / 100" (score_percent), date issued (Jalali), signer name + title + signature,
--   code bottom-right (TBZ_000117) and a QR to /verify/<code>.
-- Signer fields are copied at issue time, so old certificates keep the old head's
-- name after the council changes. Current signer lives in site_settings (certificate.*).
CREATE SEQUENCE certificate_code_seq START WITH 117;  -- set above the last code issued before the site
CREATE TABLE certificates (
  id BIGSERIAL PRIMARY KEY,
  code VARCHAR(30) NOT NULL UNIQUE,         -- public verification code: 'TBZ_' || lpad(nextval('certificate_code_seq')::text, 6, '0')
  cert_type VARCHAR(20) NOT NULL,           -- attendance (events) | completion (courses) | legacy (issued before the site, imported)
  user_id BIGINT,                           -- NULL only for legacy certificates without an account
  event_id BIGINT,                          -- attendance: required
  course_id BIGINT,                         -- completion: required
  exam_attempt_id BIGINT,                   -- the passing attempt (courses)
  recipient_name_fa VARCHAR(200),           -- snapshots at issue time; at least one of fa/en
  recipient_name_en VARCHAR(200),
  title_fa VARCHAR(300),                    -- e.g. "PLC beginners Course"; at least one of fa/en
  title_en VARCHAR(300),
  score_percent INTEGER,                    -- printed as "85 / 100"
  signer_name_fa VARCHAR(200),              -- e.g. head of branch at issue time
  signer_name_en VARCHAR(200),
  signer_title_fa VARCHAR(200),
  signer_title_en VARCHAR(200),             -- e.g. "Head of IEEE Tabriz Branch"
  signature_url VARCHAR(500),               -- transparent PNG of the signature
  pdf_url VARCHAR(500),
  issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  issued_by BIGINT,                         -- NULL = issued automatically
  revoked_at TIMESTAMPTZ,
  revoke_reason VARCHAR(300)
);


-- ===================== Elections (central council) [v1] =====================
-- Secret ballot: election_voters records WHO voted, election_votes records
-- WHAT was voted, with no link between the two. Votes must be inserted in
-- the same transaction as the voter row, and have no timestamp, so they
-- cannot be matched back to a voter.

CREATE TABLE elections (
  id BIGSERIAL PRIMARY KEY,
  slug VARCHAR(200) NOT NULL UNIQUE,
  title_fa VARCHAR(300) NOT NULL,           -- e.g. انتخابات شورای مرکزی دوره پنجم
  title_en VARCHAR(300),
  description_fa TEXT,
  description_en TEXT,
  term_number INTEGER,
  seats INTEGER NOT NULL,                   -- number of council seats
  max_choices INTEGER NOT NULL,             -- how many candidates a voter may pick
  members_only BOOLEAN NOT NULL DEFAULT TRUE, -- only approved branch members vote
  candidacy_opens_at TIMESTAMPTZ,
  candidacy_closes_at TIMESTAMPTZ,
  voting_starts_at TIMESTAMPTZ NOT NULL,
  voting_ends_at TIMESTAMPTZ NOT NULL,
  results_published_at TIMESTAMPTZ,
  status VARCHAR(20) NOT NULL DEFAULT 'draft', -- draft | candidacy | voting | closed | published
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE election_candidates (
  id BIGSERIAL PRIMARY KEY,
  election_id BIGINT NOT NULL,
  user_id BIGINT,
  full_name_fa VARCHAR(200) NOT NULL,
  full_name_en VARCHAR(200),
  photo_url VARCHAR(500),
  major VARCHAR(150),
  entry_year INTEGER,
  statement_fa TEXT,                        -- plans / manifesto
  statement_en TEXT,
  status VARCHAR(20) NOT NULL DEFAULT 'pending', -- pending | approved | rejected
  is_elected BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  UNIQUE (election_id, user_id)
);

CREATE TABLE election_voters (
  id BIGSERIAL PRIMARY KEY,
  election_id BIGINT NOT NULL,
  user_id BIGINT NOT NULL,
  voted_at TIMESTAMPTZ NOT NULL DEFAULT date_trunc('day', NOW()),
  UNIQUE (election_id, user_id)             -- one ballot per person
);

CREATE TABLE election_votes (
  election_id BIGINT NOT NULL,
  candidate_id BIGINT NOT NULL,
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY  -- v13: random, so vote rows can't be ordered back to voters
);


-- ===================== Publications: magazine, podcast [v1] =====================

CREATE TABLE publications (
  id BIGSERIAL PRIMARY KEY,
  slug VARCHAR(100) NOT NULL UNIQUE,
  pub_type VARCHAR(20) NOT NULL,            -- magazine | podcast
  name_fa VARCHAR(200) NOT NULL,            -- magazine / podcast name
  name_en VARCHAR(200),
  description_fa TEXT,
  description_en TEXT,
  cover_url VARCHAR(500),
  external_links TEXT,                      -- JSON: castbox, spotify, telegram...
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE publication_issues (
  id BIGSERIAL PRIMARY KEY,
  publication_id BIGINT NOT NULL,
  issue_number INTEGER NOT NULL,
  slug VARCHAR(300) NOT NULL UNIQUE,
  title_fa VARCHAR(300) NOT NULL,
  title_en VARCHAR(300),
  description_fa TEXT,
  description_en TEXT,
  cover_url VARCHAR(500),
  pdf_url VARCHAR(500) NOT NULL,
  page_count INTEGER,
  published_at DATE,
  status VARCHAR(20) NOT NULL DEFAULT 'draft',  -- v8: draft | published
  download_count INTEGER NOT NULL DEFAULT 0,  -- v8
  UNIQUE (publication_id, issue_number)
);

CREATE TABLE podcast_episodes (
  id BIGSERIAL PRIMARY KEY,
  publication_id BIGINT NOT NULL,
  episode_number INTEGER NOT NULL,
  is_special BOOLEAN NOT NULL DEFAULT FALSE, -- "ویژه‌نامه"
  slug VARCHAR(300) NOT NULL UNIQUE,
  title_fa VARCHAR(300) NOT NULL,
  title_en VARCHAR(300),
  description_fa TEXT,
  description_en TEXT,
  cover_url VARCHAR(500),
  audio_url VARCHAR(500) NOT NULL,
  duration_seconds INTEGER,
  guests VARCHAR(500),
  published_at DATE,
  status VARCHAR(20) NOT NULL DEFAULT 'draft',  -- v8: draft | published
  play_count INTEGER NOT NULL DEFAULT 0,  -- v8
  UNIQUE (publication_id, episode_number)
);


-- ===================== Achievements & gallery [v1] =====================

CREATE TABLE achievements (
  id BIGSERIAL PRIMARY KEY,
  title_fa VARCHAR(300) NOT NULL,
  title_en VARCHAR(300),
  description_fa TEXT,
  description_en TEXT,
  competition_name VARCHAR(300),
  rank_label_fa VARCHAR(100),               -- e.g. مقام اول
  rank_label_en VARCHAR(100),
  people VARCHAR(500),                      -- names of the members involved
  image_url VARCHAR(500),
  achieved_at DATE,
  is_featured BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE gallery_albums (
  id BIGSERIAL PRIMARY KEY,
  slug VARCHAR(300) NOT NULL UNIQUE,
  title_fa VARCHAR(300) NOT NULL,
  title_en VARCHAR(300),
  event_id BIGINT,
  cover_url VARCHAR(500),
  taken_at DATE,
  status VARCHAR(20) NOT NULL DEFAULT 'draft',  -- v8: draft | published
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE gallery_photos (
  id BIGSERIAL PRIMARY KEY,
  album_id BIGINT NOT NULL,
  url_original VARCHAR(500) NOT NULL,
  url_medium VARCHAR(500),                  -- v11: NULL while the image queue is resizing
  url_thumb VARCHAR(500),
  width INTEGER,
  height INTEGER,
  caption_fa VARCHAR(300),
  caption_en VARCHAR(300),
  sort_order INTEGER NOT NULL DEFAULT 0,
  status VARCHAR(20) NOT NULL DEFAULT 'ready',  -- v11: processing | ready | failed
  error VARCHAR(300),                           -- v11: why processing failed
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);


-- ===================== Sponsors & contact [v1] =====================

CREATE TABLE sponsors (
  id BIGSERIAL PRIMARY KEY,
  name_fa VARCHAR(200) NOT NULL,
  name_en VARCHAR(200),
  logo_url VARCHAR(500),
  website VARCHAR(500),
  tier VARCHAR(30),                         -- gold | silver | bronze | partner | media
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE event_sponsors (
  id BIGSERIAL PRIMARY KEY,
  event_id BIGINT NOT NULL,
  sponsor_id BIGINT NOT NULL,
  tier VARCHAR(30),
  UNIQUE (event_id, sponsor_id)
);

-- "تماس با ما" and "همکاری با انجمن" forms
CREATE TABLE contact_messages (
  id BIGSERIAL PRIMARY KEY,
  message_type VARCHAR(20) NOT NULL,        -- contact | partnership
  user_id BIGINT,
  full_name VARCHAR(200) NOT NULL,
  organization VARCHAR(200),
  email VARCHAR(255),
  phone VARCHAR(20),
  subject VARCHAR(300),
  message TEXT NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'new', -- new | in_progress | closed
  handled_by BIGINT,
  assigned_to BIGINT,  -- v8: who it was referred to (e.g. finance)
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Replies and internal notes on a contact message. [v8]
CREATE TABLE contact_message_replies (
  id BIGSERIAL PRIMARY KEY,
  message_id BIGINT NOT NULL,
  author_id BIGINT NOT NULL,
  kind VARCHAR(10) NOT NULL DEFAULT 'reply', -- reply (sent to the sender by email) | note (internal)
  body TEXT NOT NULL,
  sent_at TIMESTAMPTZ,                       -- when the email went out; NULL for notes or failed sends
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);



-- ===================== Site content & settings [v1] =====================

-- Banner under the landing hero: one time-boxed announcement at a time [v9; replaces the v1-v8 hero slider]
CREATE TABLE banners (
  id BIGSERIAL PRIMARY KEY,
  kind VARCHAR(20) NOT NULL DEFAULT 'deadline', -- deadline (call with a deadline) | live (happening now) | release (new issue/episode)
  tag_fa VARCHAR(150),                        -- small label above the title, e.g. «فراخوان · همایش AI»
  tag_en VARCHAR(150),
  title_fa VARCHAR(300) NOT NULL,
  title_en VARCHAR(300),
  body_fa VARCHAR(500),
  body_en VARCHAR(500),
  image_url VARCHAR(500),                     -- NULL = the kind's default board illustration
  button_label_fa VARCHAR(50),
  button_label_en VARCHAR(50),
  link_url VARCHAR(500),
  secondary_label_fa VARCHAR(50),
  secondary_label_en VARCHAR(50),
  secondary_url VARCHAR(500),
  show_from TIMESTAMPTZ,
  show_until TIMESTAMPTZ,
  countdown_to TIMESTAMPTZ,                   -- NULL = no countdown; banner hides itself when it reaches zero
  countdown_label_fa VARCHAR(100),            -- e.g. «تا پایان مهلت ارسال»
  countdown_label_en VARCHAR(100),
  priority INTEGER NOT NULL DEFAULT 100,      -- lower wins; only one banner is shown at a time
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by BIGINT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Footer "useful links" (university portal, SAMA, SAMAD, IEEE.org ...)
CREATE TABLE useful_links (
  id BIGSERIAL PRIMARY KEY,
  title_fa VARCHAR(200) NOT NULL,
  title_en VARCHAR(200),
  url VARCHAR(500) NOT NULL,
  link_group VARCHAR(30) NOT NULL DEFAULT 'university', -- university | ieee | other
  sort_order INTEGER NOT NULL DEFAULT 0
);

-- Key/value: about text, founding year, address, email, socials, stats...
CREATE TABLE site_settings (
  setting_key VARCHAR(100) PRIMARY KEY,
  value_fa TEXT,
  value_en TEXT,
  updated_by BIGINT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);


-- ===================== Foreign keys =====================

ALTER TABLE auth_sessions ADD CONSTRAINT fk_auth_sessions_user_id FOREIGN KEY (user_id) REFERENCES users (id);
ALTER TABLE role_permissions ADD CONSTRAINT fk_role_permissions_role_id FOREIGN KEY (role_id) REFERENCES roles (id);
ALTER TABLE role_permissions ADD CONSTRAINT fk_role_permissions_permission_id FOREIGN KEY (permission_id) REFERENCES permissions (id);
ALTER TABLE user_roles ADD CONSTRAINT fk_user_roles_user_id FOREIGN KEY (user_id) REFERENCES users (id);
ALTER TABLE user_roles ADD CONSTRAINT fk_user_roles_role_id FOREIGN KEY (role_id) REFERENCES roles (id);
ALTER TABLE user_roles ADD CONSTRAINT fk_user_roles_granted_by FOREIGN KEY (granted_by) REFERENCES users (id);
ALTER TABLE staff_invites ADD CONSTRAINT fk_staff_invites_role_id FOREIGN KEY (role_id) REFERENCES roles (id);
ALTER TABLE staff_invites ADD CONSTRAINT fk_staff_invites_speaker_id FOREIGN KEY (speaker_id) REFERENCES speakers (id);
ALTER TABLE staff_invites ADD CONSTRAINT fk_staff_invites_invited_by FOREIGN KEY (invited_by) REFERENCES users (id);
ALTER TABLE staff_invites ADD CONSTRAINT fk_staff_invites_accepted_user_id FOREIGN KEY (accepted_user_id) REFERENCES users (id);
ALTER TABLE audit_logs ADD CONSTRAINT fk_audit_logs_actor_id FOREIGN KEY (actor_id) REFERENCES users (id);
ALTER TABLE speakers ADD CONSTRAINT fk_speakers_created_by FOREIGN KEY (created_by) REFERENCES users (id);
ALTER TABLE courses ADD CONSTRAINT fk_courses_reviewed_by FOREIGN KEY (reviewed_by) REFERENCES users (id);
ALTER TABLE courses ADD CONSTRAINT fk_courses_created_by FOREIGN KEY (created_by) REFERENCES users (id);
ALTER TABLE course_lessons ADD CONSTRAINT fk_course_lessons_uploaded_by FOREIGN KEY (uploaded_by) REFERENCES users (id);
ALTER TABLE event_staff ADD CONSTRAINT fk_event_staff_event_id FOREIGN KEY (event_id) REFERENCES events (id);
ALTER TABLE event_staff ADD CONSTRAINT fk_event_staff_user_id FOREIGN KEY (user_id) REFERENCES users (id);
ALTER TABLE instructor_earnings ADD CONSTRAINT fk_instructor_earnings_speaker_id FOREIGN KEY (speaker_id) REFERENCES speakers (id);
ALTER TABLE instructor_earnings ADD CONSTRAINT fk_instructor_earnings_course_id FOREIGN KEY (course_id) REFERENCES courses (id);
ALTER TABLE instructor_earnings ADD CONSTRAINT fk_instructor_earnings_enrollment_id FOREIGN KEY (enrollment_id) REFERENCES enrollments (id);
ALTER TABLE instructor_earnings ADD CONSTRAINT fk_instructor_earnings_payment_id FOREIGN KEY (payment_id) REFERENCES payments (id);
ALTER TABLE instructor_earnings ADD CONSTRAINT fk_instructor_earnings_payout_id FOREIGN KEY (payout_id) REFERENCES instructor_payouts (id);
ALTER TABLE instructor_payouts ADD CONSTRAINT fk_instructor_payouts_speaker_id FOREIGN KEY (speaker_id) REFERENCES speakers (id);
ALTER TABLE instructor_payouts ADD CONSTRAINT fk_instructor_payouts_created_by FOREIGN KEY (created_by) REFERENCES users (id);
ALTER TABLE instructor_payouts ADD CONSTRAINT fk_instructor_payouts_paid_by FOREIGN KEY (paid_by) REFERENCES users (id);
ALTER TABLE user_education ADD CONSTRAINT fk_user_education_user_id FOREIGN KEY (user_id) REFERENCES users (id);
ALTER TABLE user_education ADD CONSTRAINT fk_user_education_faculty_id FOREIGN KEY (faculty_id) REFERENCES faculties (id);
ALTER TABLE user_education ADD CONSTRAINT fk_user_education_major_id FOREIGN KEY (major_id) REFERENCES majors (id);
ALTER TABLE user_education ADD CONSTRAINT fk_user_education_specialization_id FOREIGN KEY (specialization_id) REFERENCES specializations (id);
ALTER TABLE user_residence ADD CONSTRAINT fk_user_residence_user_id FOREIGN KEY (user_id) REFERENCES users (id);
ALTER TABLE user_residence ADD CONSTRAINT fk_user_residence_province_id FOREIGN KEY (province_id) REFERENCES provinces (id);
ALTER TABLE user_residence ADD CONSTRAINT fk_user_residence_city_id FOREIGN KEY (city_id) REFERENCES cities (id);
ALTER TABLE user_residence ADD CONSTRAINT fk_user_residence_dormitory_id FOREIGN KEY (dormitory_id) REFERENCES dormitories (id);
ALTER TABLE cities ADD CONSTRAINT fk_cities_province_id FOREIGN KEY (province_id) REFERENCES provinces (id);
ALTER TABLE faculty_majors ADD CONSTRAINT fk_faculty_majors_faculty_id FOREIGN KEY (faculty_id) REFERENCES faculties (id);
ALTER TABLE faculty_majors ADD CONSTRAINT fk_faculty_majors_major_id FOREIGN KEY (major_id) REFERENCES majors (id);
ALTER TABLE specializations ADD CONSTRAINT fk_specializations_major_id FOREIGN KEY (major_id) REFERENCES majors (id);
ALTER TABLE memberships ADD CONSTRAINT fk_memberships_user_id FOREIGN KEY (user_id) REFERENCES users (id);
ALTER TABLE memberships ADD CONSTRAINT fk_memberships_reviewed_by FOREIGN KEY (reviewed_by) REFERENCES users (id);
ALTER TABLE team_members ADD CONSTRAINT fk_team_members_user_id FOREIGN KEY (user_id) REFERENCES users (id);
ALTER TABLE speakers ADD CONSTRAINT fk_speakers_user_id FOREIGN KEY (user_id) REFERENCES users (id);

ALTER TABLE posts ADD CONSTRAINT fk_posts_category_id FOREIGN KEY (category_id) REFERENCES post_categories (id);
ALTER TABLE posts ADD CONSTRAINT fk_posts_author_id FOREIGN KEY (author_id) REFERENCES users (id);
ALTER TABLE posts ADD CONSTRAINT fk_posts_related_event_id FOREIGN KEY (related_event_id) REFERENCES events (id);
ALTER TABLE post_tags ADD CONSTRAINT fk_post_tags_post_id FOREIGN KEY (post_id) REFERENCES posts (id);
ALTER TABLE post_tags ADD CONSTRAINT fk_post_tags_tag_id FOREIGN KEY (tag_id) REFERENCES tags (id);

ALTER TABLE events ADD CONSTRAINT fk_events_created_by FOREIGN KEY (created_by) REFERENCES users (id);
ALTER TABLE event_sessions ADD CONSTRAINT fk_event_sessions_event_id FOREIGN KEY (event_id) REFERENCES events (id);
ALTER TABLE event_speakers ADD CONSTRAINT fk_event_speakers_event_id FOREIGN KEY (event_id) REFERENCES events (id);
ALTER TABLE event_speakers ADD CONSTRAINT fk_event_speakers_speaker_id FOREIGN KEY (speaker_id) REFERENCES speakers (id);
ALTER TABLE event_speakers ADD CONSTRAINT fk_event_speakers_session_id FOREIGN KEY (session_id) REFERENCES event_sessions (id);
ALTER TABLE event_form_fields ADD CONSTRAINT fk_event_form_fields_event_id FOREIGN KEY (event_id) REFERENCES events (id);
ALTER TABLE event_teams ADD CONSTRAINT fk_event_teams_event_id FOREIGN KEY (event_id) REFERENCES events (id);
ALTER TABLE event_teams ADD CONSTRAINT fk_event_teams_leader_user_id FOREIGN KEY (leader_user_id) REFERENCES users (id);
ALTER TABLE event_registrations ADD CONSTRAINT fk_event_registrations_event_id FOREIGN KEY (event_id) REFERENCES events (id);
ALTER TABLE event_registrations ADD CONSTRAINT fk_event_registrations_user_id FOREIGN KEY (user_id) REFERENCES users (id);
ALTER TABLE event_registrations ADD CONSTRAINT fk_event_registrations_team_id FOREIGN KEY (team_id) REFERENCES event_teams (id);
ALTER TABLE event_registrations ADD CONSTRAINT fk_event_registrations_discount_code_id FOREIGN KEY (discount_code_id) REFERENCES discount_codes (id);
ALTER TABLE event_registrations ADD CONSTRAINT fk_event_registrations_payment_id FOREIGN KEY (payment_id) REFERENCES payments (id);
ALTER TABLE registration_answers ADD CONSTRAINT fk_registration_answers_registration_id FOREIGN KEY (registration_id) REFERENCES event_registrations (id);
ALTER TABLE registration_answers ADD CONSTRAINT fk_registration_answers_field_id FOREIGN KEY (field_id) REFERENCES event_form_fields (id);
ALTER TABLE session_attendance ADD CONSTRAINT fk_session_attendance_session_id FOREIGN KEY (session_id) REFERENCES event_sessions (id);
ALTER TABLE session_attendance ADD CONSTRAINT fk_session_attendance_registration_id FOREIGN KEY (registration_id) REFERENCES event_registrations (id);
ALTER TABLE session_attendance ADD CONSTRAINT fk_session_attendance_checked_in_by FOREIGN KEY (checked_in_by) REFERENCES users (id);

ALTER TABLE course_instructors ADD CONSTRAINT fk_course_instructors_course_id FOREIGN KEY (course_id) REFERENCES courses (id);
ALTER TABLE course_instructors ADD CONSTRAINT fk_course_instructors_speaker_id FOREIGN KEY (speaker_id) REFERENCES speakers (id);
ALTER TABLE course_sections ADD CONSTRAINT fk_course_sections_course_id FOREIGN KEY (course_id) REFERENCES courses (id);
ALTER TABLE course_lessons ADD CONSTRAINT fk_course_lessons_section_id FOREIGN KEY (section_id) REFERENCES course_sections (id);
ALTER TABLE lesson_attachments ADD CONSTRAINT fk_lesson_attachments_lesson_id FOREIGN KEY (lesson_id) REFERENCES course_lessons (id);
ALTER TABLE enrollments ADD CONSTRAINT fk_enrollments_course_id FOREIGN KEY (course_id) REFERENCES courses (id);
ALTER TABLE enrollments ADD CONSTRAINT fk_enrollments_user_id FOREIGN KEY (user_id) REFERENCES users (id);
ALTER TABLE enrollments ADD CONSTRAINT fk_enrollments_discount_code_id FOREIGN KEY (discount_code_id) REFERENCES discount_codes (id);
ALTER TABLE enrollments ADD CONSTRAINT fk_enrollments_payment_id FOREIGN KEY (payment_id) REFERENCES payments (id);
ALTER TABLE lesson_progress ADD CONSTRAINT fk_lesson_progress_enrollment_id FOREIGN KEY (enrollment_id) REFERENCES enrollments (id);
ALTER TABLE lesson_progress ADD CONSTRAINT fk_lesson_progress_lesson_id FOREIGN KEY (lesson_id) REFERENCES course_lessons (id);

ALTER TABLE exams ADD CONSTRAINT fk_exams_course_id FOREIGN KEY (course_id) REFERENCES courses (id);
ALTER TABLE exam_questions ADD CONSTRAINT fk_exam_questions_exam_id FOREIGN KEY (exam_id) REFERENCES exams (id);
ALTER TABLE exam_options ADD CONSTRAINT fk_exam_options_question_id FOREIGN KEY (question_id) REFERENCES exam_questions (id);
ALTER TABLE exam_attempts ADD CONSTRAINT fk_exam_attempts_exam_id FOREIGN KEY (exam_id) REFERENCES exams (id);
ALTER TABLE exam_attempts ADD CONSTRAINT fk_exam_attempts_enrollment_id FOREIGN KEY (enrollment_id) REFERENCES enrollments (id);
ALTER TABLE exam_attempt_questions ADD CONSTRAINT fk_exam_attempt_questions_attempt_id FOREIGN KEY (attempt_id) REFERENCES exam_attempts (id);
ALTER TABLE exam_attempt_questions ADD CONSTRAINT fk_exam_attempt_questions_question_id FOREIGN KEY (question_id) REFERENCES exam_questions (id);
ALTER TABLE exam_answers ADD CONSTRAINT fk_exam_answers_attempt_id FOREIGN KEY (attempt_id) REFERENCES exam_attempts (id);
ALTER TABLE exam_answers ADD CONSTRAINT fk_exam_answers_question_id FOREIGN KEY (question_id) REFERENCES exam_questions (id);
ALTER TABLE exam_answers ADD CONSTRAINT fk_exam_answers_option_id FOREIGN KEY (option_id) REFERENCES exam_options (id);

ALTER TABLE discount_codes ADD CONSTRAINT fk_discount_codes_event_id FOREIGN KEY (event_id) REFERENCES events (id);
ALTER TABLE discount_codes ADD CONSTRAINT fk_discount_codes_course_id FOREIGN KEY (course_id) REFERENCES courses (id);
ALTER TABLE payments ADD CONSTRAINT fk_payments_user_id FOREIGN KEY (user_id) REFERENCES users (id);

ALTER TABLE certificates ADD CONSTRAINT fk_certificates_user_id FOREIGN KEY (user_id) REFERENCES users (id);
ALTER TABLE certificates ADD CONSTRAINT fk_certificates_event_id FOREIGN KEY (event_id) REFERENCES events (id);
ALTER TABLE certificates ADD CONSTRAINT fk_certificates_course_id FOREIGN KEY (course_id) REFERENCES courses (id);
ALTER TABLE certificates ADD CONSTRAINT fk_certificates_exam_attempt_id FOREIGN KEY (exam_attempt_id) REFERENCES exam_attempts (id);
ALTER TABLE certificates ADD CONSTRAINT fk_certificates_issued_by FOREIGN KEY (issued_by) REFERENCES users (id);

ALTER TABLE election_candidates ADD CONSTRAINT fk_election_candidates_election_id FOREIGN KEY (election_id) REFERENCES elections (id);
ALTER TABLE election_candidates ADD CONSTRAINT fk_election_candidates_user_id FOREIGN KEY (user_id) REFERENCES users (id);
ALTER TABLE election_voters ADD CONSTRAINT fk_election_voters_election_id FOREIGN KEY (election_id) REFERENCES elections (id);
ALTER TABLE election_voters ADD CONSTRAINT fk_election_voters_user_id FOREIGN KEY (user_id) REFERENCES users (id);
ALTER TABLE election_votes ADD CONSTRAINT fk_election_votes_election_id FOREIGN KEY (election_id) REFERENCES elections (id);
ALTER TABLE election_votes ADD CONSTRAINT fk_election_votes_candidate_id FOREIGN KEY (candidate_id) REFERENCES election_candidates (id);

ALTER TABLE publication_issues ADD CONSTRAINT fk_publication_issues_publication_id FOREIGN KEY (publication_id) REFERENCES publications (id);
ALTER TABLE podcast_episodes ADD CONSTRAINT fk_podcast_episodes_publication_id FOREIGN KEY (publication_id) REFERENCES publications (id);

ALTER TABLE gallery_albums ADD CONSTRAINT fk_gallery_albums_event_id FOREIGN KEY (event_id) REFERENCES events (id);
ALTER TABLE gallery_photos ADD CONSTRAINT fk_gallery_photos_album_id FOREIGN KEY (album_id) REFERENCES gallery_albums (id);

ALTER TABLE event_sponsors ADD CONSTRAINT fk_event_sponsors_event_id FOREIGN KEY (event_id) REFERENCES events (id);
ALTER TABLE event_sponsors ADD CONSTRAINT fk_event_sponsors_sponsor_id FOREIGN KEY (sponsor_id) REFERENCES sponsors (id);
ALTER TABLE contact_messages ADD CONSTRAINT fk_contact_messages_user_id FOREIGN KEY (user_id) REFERENCES users (id);
ALTER TABLE contact_messages ADD CONSTRAINT fk_contact_messages_handled_by FOREIGN KEY (handled_by) REFERENCES users (id);
ALTER TABLE site_settings ADD CONSTRAINT fk_site_settings_updated_by FOREIGN KEY (updated_by) REFERENCES users (id);


-- v8
ALTER TABLE competition_scores ADD CONSTRAINT fk_competition_scores_event_id FOREIGN KEY (event_id) REFERENCES events (id);
ALTER TABLE competition_scores ADD CONSTRAINT fk_competition_scores_team_id FOREIGN KEY (team_id) REFERENCES event_teams (id);
ALTER TABLE competition_scores ADD CONSTRAINT fk_competition_scores_registration_id FOREIGN KEY (registration_id) REFERENCES event_registrations (id);
ALTER TABLE competition_scores ADD CONSTRAINT fk_competition_scores_recorded_by FOREIGN KEY (recorded_by) REFERENCES users (id);
ALTER TABLE event_submissions ADD CONSTRAINT fk_event_submissions_event_id FOREIGN KEY (event_id) REFERENCES events (id);
ALTER TABLE event_submissions ADD CONSTRAINT fk_event_submissions_user_id FOREIGN KEY (user_id) REFERENCES users (id);
ALTER TABLE event_submissions ADD CONSTRAINT fk_event_submissions_reviewed_by FOREIGN KEY (reviewed_by) REFERENCES users (id);
ALTER TABLE contact_message_replies ADD CONSTRAINT fk_contact_message_replies_message_id FOREIGN KEY (message_id) REFERENCES contact_messages (id);
ALTER TABLE contact_message_replies ADD CONSTRAINT fk_contact_message_replies_author_id FOREIGN KEY (author_id) REFERENCES users (id);
ALTER TABLE contact_messages ADD CONSTRAINT fk_contact_messages_assigned_to FOREIGN KEY (assigned_to) REFERENCES users (id);
ALTER TABLE payments ADD CONSTRAINT fk_payments_refunded_by FOREIGN KEY (refunded_by) REFERENCES users (id);


-- v9
ALTER TABLE banners ADD CONSTRAINT fk_banners_created_by FOREIGN KEY (created_by) REFERENCES users (id);

-- ===================== CHECK constraints =====================

-- ---------- CHECK constraints ----------
ALTER TABLE users ADD CONSTRAINT users_national_code_pair
  CHECK ((national_code_enc IS NULL) = (national_code_hash IS NULL));
ALTER TABLE users ADD CONSTRAINT users_foreign_id_pair
  CHECK ((foreign_id_enc IS NULL) = (foreign_id_hash IS NULL));
ALTER TABLE users ADD CONSTRAINT users_identity_hash_fmt
  CHECK ((national_code_hash IS NULL OR national_code_hash ~ '^[0-9a-f]{64}$')
     AND (foreign_id_hash IS NULL OR foreign_id_hash ~ '^[0-9a-f]{64}$'));
ALTER TABLE users ADD CONSTRAINT users_one_identity
  CHECK (national_code_hash IS NULL OR foreign_id_hash IS NULL);
ALTER TABLE course_instructors ADD CONSTRAINT ci_share_chk CHECK (revenue_share_percent IS NULL OR revenue_share_percent BETWEEN 0 AND 100);

ALTER TABLE events ADD CONSTRAINT events_time_chk CHECK (ends_at >= starts_at);
ALTER TABLE events ADD CONSTRAINT events_team_chk
  CHECK (NOT is_team_based OR (min_team_size >= 1 AND max_team_size >= min_team_size));
ALTER TABLE event_sessions ADD CONSTRAINT sessions_time_chk CHECK (ends_at > starts_at);

ALTER TABLE certificates ADD CONSTRAINT cert_type_source_chk CHECK (
     (cert_type = 'attendance' AND event_id IS NOT NULL AND course_id IS NULL AND user_id IS NOT NULL)
  OR (cert_type = 'completion' AND course_id IS NOT NULL AND event_id IS NULL AND user_id IS NOT NULL)
  OR (cert_type = 'legacy'     AND event_id IS NULL AND course_id IS NULL));
ALTER TABLE certificates ADD CONSTRAINT cert_names_chk CHECK (
  COALESCE(recipient_name_fa, recipient_name_en) IS NOT NULL AND COALESCE(title_fa, title_en) IS NOT NULL);
ALTER TABLE certificates ADD CONSTRAINT cert_score_chk CHECK (score_percent IS NULL OR score_percent BETWEEN 0 AND 100);

ALTER TABLE discount_codes ADD CONSTRAINT discount_one_kind_chk
  CHECK ((percent_off IS NULL) <> (amount_off IS NULL));
ALTER TABLE discount_codes ADD CONSTRAINT discount_percent_chk
  CHECK (percent_off IS NULL OR percent_off BETWEEN 1 AND 100);

ALTER TABLE exams ADD CONSTRAINT exam_passing_chk CHECK (passing_score BETWEEN 0 AND 100);
ALTER TABLE elections ADD CONSTRAINT election_choices_chk CHECK (max_choices BETWEEN 1 AND seats);
ALTER TABLE elections ADD CONSTRAINT election_time_chk CHECK (voting_ends_at > voting_starts_at);

-- Education: fields required per student_status
ALTER TABLE user_education ADD CONSTRAINT edu_status_chk CHECK (
  (student_status = 'tabriz'           AND faculty_id IS NOT NULL AND major_id IS NOT NULL AND student_id IS NOT NULL
                                       AND university_name IS NULL AND faculty_name IS NULL AND last_degree IS NULL) OR
  (student_status = 'other_university' AND university_name IS NOT NULL AND faculty_name IS NOT NULL AND major_id IS NOT NULL
                                       AND student_id IS NOT NULL AND faculty_id IS NULL AND last_degree IS NULL) OR
  (student_status = 'not_student'      AND last_degree IS NOT NULL AND faculty_id IS NULL AND major_id IS NULL
                                       AND student_id IS NULL AND university_name IS NULL)
);
-- Residence: native -> address + postal code; non-native -> dorm (+ postal code or PO box)
ALTER TABLE user_residence ADD CONSTRAINT res_kind_chk CHECK (
  (residency = 'native'     AND address IS NOT NULL AND postal_code IS NOT NULL) OR
  (residency = 'non_native' AND (dormitory_id IS NOT NULL OR dormitory_other IS NOT NULL)
                            AND (postal_code IS NOT NULL OR po_box IS NOT NULL)) OR
  (residency IS NULL        AND address IS NOT NULL AND postal_code IS NOT NULL)   -- not a student
);
ALTER TABLE user_residence ADD CONSTRAINT res_postal_fmt CHECK (postal_code IS NULL OR postal_code ~ '^[0-9]{10}$');

-- ---------- Indexes for the common queries ----------
CREATE INDEX posts_list_idx        ON posts (post_type, status, published_at DESC);
CREATE INDEX events_list_idx       ON events (status, starts_at);
CREATE INDEX event_sessions_ev_idx ON event_sessions (event_id, starts_at);
CREATE INDEX registrations_user_idx ON event_registrations (user_id);
CREATE INDEX enrollments_user_idx  ON enrollments (user_id);
CREATE INDEX certificates_user_idx ON certificates (user_id);
CREATE INDEX otp_target_idx        ON otp_codes (target, created_at DESC);
CREATE INDEX election_votes_count_idx ON election_votes (election_id, candidate_id);
CREATE INDEX gallery_photos_album_idx ON gallery_photos (album_id, sort_order);
CREATE INDEX payments_user_idx     ON payments (user_id, created_at DESC);
CREATE INDEX cities_province_idx   ON cities (province_id);
CREATE INDEX spec_major_idx        ON specializations (major_id);

-- v8
ALTER TABLE competition_scores ADD CONSTRAINT score_entrant_chk CHECK ((team_id IS NULL) <> (registration_id IS NULL));
ALTER TABLE competition_scores ADD CONSTRAINT score_round_chk CHECK (round_no >= 1 AND (best_time_ms IS NULL OR best_time_ms >= 0));
ALTER TABLE event_submissions ADD CONSTRAINT submission_status_chk CHECK (status IN ('submitted', 'accepted', 'rejected', 'withdrawn'));
ALTER TABLE events ADD CONSTRAINT events_level_chk CHECK (level IS NULL OR level IN ('beginner', 'intermediate', 'advanced'));
ALTER TABLE event_sessions ADD CONSTRAINT sessions_type_chk CHECK (session_type IN ('session', 'talk', 'panel', 'workshop', 'break', 'ceremony'));
ALTER TABLE publication_issues ADD CONSTRAINT issue_status_chk CHECK (status IN ('draft', 'published'));
ALTER TABLE podcast_episodes ADD CONSTRAINT episode_status_chk CHECK (status IN ('draft', 'published'));
ALTER TABLE gallery_albums ADD CONSTRAINT album_status_chk CHECK (status IN ('draft', 'published'));
ALTER TABLE contact_message_replies ADD CONSTRAINT reply_kind_chk CHECK (kind IN ('reply', 'note'));
ALTER TABLE courses ADD CONSTRAINT course_list_price_chk CHECK (list_price IS NULL OR list_price > price);
-- v9
ALTER TABLE banners ADD CONSTRAINT banner_kind_chk CHECK (kind IN ('deadline', 'live', 'release'));
ALTER TABLE banners ADD CONSTRAINT banner_window_chk CHECK (show_from IS NULL OR show_until IS NULL OR show_until > show_from);
ALTER TABLE banners ADD CONSTRAINT banner_countdown_chk CHECK (countdown_to IS NULL OR kind <> 'release');
CREATE INDEX earnings_speaker_idx  ON instructor_earnings (speaker_id, status, available_at);
CREATE INDEX user_roles_user_idx   ON user_roles (user_id);
CREATE INDEX audit_entity_idx      ON audit_logs (entity_type, entity_id, created_at DESC);
CREATE INDEX lessons_section_idx   ON course_lessons (section_id, sort_order);

-- v8
CREATE UNIQUE INDEX scores_team_round_uq ON competition_scores (team_id, round_no) WHERE team_id IS NOT NULL;
CREATE UNIQUE INDEX scores_reg_round_uq  ON competition_scores (registration_id, round_no) WHERE registration_id IS NOT NULL;
CREATE INDEX scores_board_idx            ON competition_scores (event_id, round_no, score DESC);
CREATE INDEX submissions_event_idx       ON event_submissions (event_id, status);
CREATE UNIQUE INDEX submissions_one_per_user ON event_submissions (event_id, user_id) WHERE status <> 'withdrawn';
CREATE INDEX replies_message_idx         ON contact_message_replies (message_id, created_at);
-- v9: the landing picks WHERE is_active AND now() within the window ORDER BY priority, created_at DESC LIMIT 1
CREATE INDEX banners_pick_idx ON banners (priority, created_at DESC) WHERE is_active;


-- ===================== Seed: roles & permissions =====================
-- (ERD Studio / DrawSQL may skip these INSERTs; they are for the real database)

INSERT INTO roles (role_key, name_fa, name_en, description_fa, is_system) VALUES
 ('super_admin',    'مدیر ارشد',        'Super admin',    'همهٔ دسترسی‌ها، از جمله مدیریت نقش‌ها',            TRUE),
 ('admin',          'ادمین',            'Admin',          'مدیریت سایت به‌جز نقش‌ها و تنظیمات حساس',        TRUE),
 ('instructor',     'مدرس',             'Instructor',     'فقط دوره‌های خودش: محتوا، ویدیو، آزمون و آمار',   TRUE),
 ('content_editor', 'دبیر محتوا',       'Content editor', 'اخبار، وبلاگ، نشریه، پادکست و گالری',             TRUE),
 ('event_manager',  'مسئول رویداد',     'Event manager',  'ساخت و مدیریت رویدادها و ثبت‌نام‌ها',               TRUE),
 ('finance',        'دبیر مالی',        'Finance',        'پرداخت‌ها، بازگشت وجه و کدهای تخفیف',              TRUE),
 ('checkin_staff',  'نیروی اجرایی',     'Check-in staff', 'فقط اسکن بلیت در رویدادهایی که بهش سپرده شده',   TRUE);

INSERT INTO permissions (perm_key, group_key, name_fa) VALUES
 ('members.review',        'members',      'بررسی و تأیید درخواست عضویت'),
 ('members.view',          'members',      'مشاهدهٔ اطلاعات اعضا'),
 ('events.manage',         'events',       'ساخت و ویرایش همهٔ رویدادها'),
 ('events.manage_own',     'events',       'ویرایش رویدادهایی که مسئولش هست'),
 ('events.checkin',        'events',       'ثبت حضور و اسکن بلیت'),
 ('courses.manage',        'courses',      'ساخت و ویرایش همهٔ دوره‌ها'),
 ('courses.manage_own',    'courses',      'ویرایش محتوای دوره‌های خودش'),
 ('courses.upload_video',  'courses',      'آپلود ویدیو'),
 ('courses.publish',       'courses',      'انتشار دوره و تعیین قیمت'),
 ('courses.view_students', 'courses',      'مشاهدهٔ دانشجوها و پیشرفتشون'),
 ('exams.manage_own',      'courses',      'مدیریت سؤال‌های آزمون دوره‌های خودش'),
 ('content.manage',        'content',      'اخبار، وبلاگ، نشریه، پادکست، گالری'),
 ('elections.manage',      'elections',    'مدیریت انتخابات'),
 ('payments.view',         'finance',      'مشاهدهٔ تراکنش‌ها'),
 ('payments.refund',       'finance',      'بازگشت وجه'),
 ('discounts.manage',      'finance',      'مدیریت کدهای تخفیف'),
 ('certificates.issue',    'certificates', 'صدور گواهی'),
 ('certificates.revoke',   'certificates', 'ابطال گواهی'),
 ('messages.manage',       'settings',     'پاسخ به پیام‌ها'),
 ('settings.manage',       'settings',     'تنظیمات سایت و دادهٔ مرجع'),
 ('users.manage_roles',    'users',        'دادن و گرفتن نقش، دعوت مدرس'),
 ('earnings.view_own',     'finance',      'مشاهدهٔ درآمد خودش (مدرس)'),
 ('payouts.manage',        'finance',      'تسویه با مدرس‌ها');

-- super_admin: everything
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r CROSS JOIN permissions p WHERE r.role_key = 'super_admin';
-- admin: everything except role management
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r CROSS JOIN permissions p WHERE r.role_key = 'admin' AND p.perm_key <> 'users.manage_roles';
-- the rest
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON (
     (r.role_key = 'instructor'     AND p.perm_key IN ('courses.manage_own', 'courses.upload_video', 'courses.view_students', 'exams.manage_own'))
  OR (r.role_key = 'content_editor' AND p.perm_key IN ('content.manage'))
  OR (r.role_key = 'event_manager'  AND p.perm_key IN ('events.manage', 'events.checkin', 'certificates.issue', 'members.view'))
  OR (r.role_key = 'finance'        AND p.perm_key IN ('payments.view', 'payments.refund', 'discounts.manage', 'payouts.manage'))
  OR (r.role_key = 'instructor'     AND p.perm_key IN ('earnings.view_own'))
  OR (r.role_key = 'checkin_staff'  AND p.perm_key IN ('events.checkin'))
);


-- ===================== Certificate settings (current signer) [v6] =====================
-- Copied onto each certificate when it is issued. Admin edits these on the certificate template page.
INSERT INTO site_settings (setting_key, value_fa, value_en) VALUES
 ('certificate.code_prefix',   'TBZ_', 'TBZ_'),
 ('certificate.signer_name',   NULL,   'Kia Farid Talebnia'),
 ('certificate.signer_title',  'رئیس شاخهٔ دانشجویی IEEE تبریز', 'Head of IEEE Tabriz Branch'),
 ('certificate.signature_url', NULL,   NULL);


-- ===================== v11: content rules (phase 2) =====================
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
ALTER TABLE gallery_photos ADD CONSTRAINT photo_status_chk CHECK (status IN ('processing', 'ready', 'failed'));
ALTER TABLE gallery_photos ADD CONSTRAINT photo_ready_chk CHECK (status <> 'ready' OR (url_medium IS NOT NULL AND url_thumb IS NOT NULL));

-- indexes
CREATE INDEX post_tags_tag_idx ON post_tags (tag_id);
CREATE INDEX posts_category_idx ON posts (category_id);
CREATE INDEX posts_featured_idx ON posts (published_at DESC) WHERE is_featured;
CREATE INDEX contact_inbox_idx ON contact_messages (status, created_at DESC);
CREATE INDEX achievements_list_idx ON achievements (achieved_at DESC);


-- ===================== v12: events, payments, certificates (phase 3) =====================
-- events
ALTER TABLE events ADD CONSTRAINT events_type_chk CHECK (event_type IN ('workshop', 'class', 'conference', 'competition', 'webinar', 'visit', 'other'));
ALTER TABLE events ADD CONSTRAINT events_status_chk CHECK (status IN ('draft', 'published', 'cancelled'));
ALTER TABLE events ADD CONSTRAINT events_price_chk CHECK (price >= 0 AND (member_price IS NULL OR (member_price >= 0 AND member_price <= price)));
ALTER TABLE events ADD CONSTRAINT events_capacity_chk CHECK (capacity IS NULL OR capacity > 0);
ALTER TABLE events ADD CONSTRAINT events_reg_window_chk CHECK (registration_opens_at IS NULL OR registration_closes_at IS NULL OR registration_closes_at > registration_opens_at);
ALTER TABLE events ADD CONSTRAINT events_certificate_chk CHECK (certificate_min_attendance IS NULL OR (certificate_min_attendance BETWEEN 0 AND 100));
ALTER TABLE event_speakers ADD CONSTRAINT event_speakers_role_chk CHECK (role IN ('speaker', 'instructor', 'judge', 'mentor', 'host'));
ALTER TABLE event_staff ADD CONSTRAINT event_staff_role_chk CHECK (staff_role IN ('manager', 'checkin'));
ALTER TABLE event_form_fields ADD CONSTRAINT form_field_type_chk CHECK (field_type IN ('text', 'textarea', 'number', 'select', 'multiselect', 'checkbox', 'file'));
ALTER TABLE event_form_fields ADD CONSTRAINT form_field_options_chk CHECK (field_type NOT IN ('select', 'multiselect') OR options IS NOT NULL);

-- registrations
ALTER TABLE event_registrations ADD CONSTRAINT registration_status_chk CHECK (status IN ('pending_payment', 'confirmed', 'waitlisted', 'cancelled'));
ALTER TABLE event_registrations ADD CONSTRAINT registration_amount_chk CHECK (amount >= 0);
ALTER TABLE event_registrations ADD CONSTRAINT registration_hold_chk CHECK (status <> 'pending_payment' OR hold_expires_at IS NOT NULL);
ALTER TABLE event_registrations ADD CONSTRAINT registration_ticket_chk CHECK (status <> 'confirmed' OR checkin_code IS NOT NULL);

-- payments (amounts in Rials)
ALTER TABLE payments ADD CONSTRAINT payment_amount_chk CHECK (amount > 0);
ALTER TABLE payments ADD CONSTRAINT payment_purpose_chk CHECK (purpose IN ('event', 'course'));
ALTER TABLE payments ADD CONSTRAINT payment_status_chk CHECK (status IN ('pending', 'paid', 'failed', 'refunded'));
ALTER TABLE payments ADD CONSTRAINT payment_paid_chk CHECK (status NOT IN ('paid', 'refunded') OR (paid_at IS NOT NULL AND ref_id IS NOT NULL));
ALTER TABLE payments ADD CONSTRAINT payment_refund_chk CHECK (status <> 'refunded' OR refunded_at IS NOT NULL);

-- discount codes
ALTER TABLE discount_codes ADD CONSTRAINT discount_amount_chk CHECK (amount_off IS NULL OR amount_off > 0);
ALTER TABLE discount_codes ADD CONSTRAINT discount_scope_chk CHECK (
  (applies_to IN ('all', 'events', 'courses') AND event_id IS NULL AND course_id IS NULL)
  OR (applies_to = 'one_event' AND event_id IS NOT NULL AND course_id IS NULL)
  OR (applies_to = 'one_course' AND course_id IS NOT NULL AND event_id IS NULL));
ALTER TABLE discount_codes ADD CONSTRAINT discount_uses_chk CHECK (used_count >= 0 AND (max_uses IS NULL OR (max_uses > 0 AND used_count <= max_uses)));
ALTER TABLE discount_codes ADD CONSTRAINT discount_window_chk CHECK (valid_from IS NULL OR valid_until IS NULL OR valid_until > valid_from);

-- certificates
ALTER TABLE certificates ADD CONSTRAINT cert_type_chk CHECK (cert_type IN ('attendance', 'completion', 'legacy'));
ALTER TABLE certificates ADD CONSTRAINT cert_revoke_chk CHECK ((revoked_at IS NULL) = (revoke_reason IS NULL));

-- indexes
CREATE INDEX registrations_event_status_idx ON event_registrations (event_id, status);
CREATE INDEX registrations_payment_idx ON event_registrations (payment_id) WHERE payment_id IS NOT NULL;
CREATE INDEX registrations_hold_idx ON event_registrations (hold_expires_at) WHERE status = 'pending_payment';
CREATE INDEX registrations_team_idx ON event_registrations (team_id) WHERE team_id IS NOT NULL;
CREATE INDEX event_staff_user_idx ON event_staff (user_id);
CREATE INDEX event_speakers_speaker_idx ON event_speakers (speaker_id);
CREATE INDEX attendance_registration_idx ON session_attendance (registration_id);
CREATE INDEX certificates_event_idx ON certificates (event_id) WHERE event_id IS NOT NULL;
-- one attendance certificate per person per event (revoked ones don't count)
CREATE UNIQUE INDEX certificates_one_per_event ON certificates (event_id, user_id) WHERE event_id IS NOT NULL AND revoked_at IS NULL;
CREATE INDEX payments_status_idx ON payments (status, created_at DESC);


-- ===================== v13: courses, exams, earnings, elections (phase 4) =====================
-- courses
ALTER TABLE courses ADD CONSTRAINT courses_status_chk CHECK (status IN ('draft', 'in_review', 'changes_requested', 'published', 'archived'));
ALTER TABLE courses ADD CONSTRAINT courses_level_chk CHECK (level IS NULL OR level IN ('beginner', 'intermediate', 'advanced'));
ALTER TABLE courses ADD CONSTRAINT courses_lang_chk CHECK (content_lang IN ('fa', 'en'));
ALTER TABLE courses ADD CONSTRAINT courses_price_chk CHECK (price >= 0 AND (member_price IS NULL OR (member_price >= 0 AND member_price <= price)) AND (list_price IS NULL OR list_price > price));
ALTER TABLE courses ADD CONSTRAINT courses_published_chk CHECK (status <> 'published' OR published_at IS NOT NULL);
ALTER TABLE course_instructors ADD CONSTRAINT instructor_share_chk CHECK (revenue_share_percent IS NULL OR revenue_share_percent BETWEEN 0 AND 100);
ALTER TABLE course_lessons ADD CONSTRAINT lesson_video_status_chk CHECK (video_status IN ('none', 'uploading', 'processing', 'ready', 'failed'));
ALTER TABLE course_lessons ADD CONSTRAINT lesson_video_ready_chk CHECK (video_status <> 'ready' OR video_asset_id IS NOT NULL);
ALTER TABLE lesson_progress ADD CONSTRAINT progress_numbers_chk CHECK (watched_seconds >= 0 AND last_position_seconds >= 0);
ALTER TABLE enrollments ADD CONSTRAINT enrollment_status_chk CHECK (status IN ('pending_payment', 'active', 'refunded'));
ALTER TABLE enrollments ADD CONSTRAINT enrollment_amount_chk CHECK (amount >= 0);

-- exams
ALTER TABLE exams ADD CONSTRAINT exam_numbers_chk CHECK (passing_score BETWEEN 1 AND 100 AND max_attempts >= 1 AND (time_limit_minutes IS NULL OR time_limit_minutes > 0) AND (questions_per_attempt IS NULL OR questions_per_attempt > 0));
ALTER TABLE exam_questions ADD CONSTRAINT question_points_chk CHECK (points > 0);
ALTER TABLE exam_attempts ADD CONSTRAINT attempt_score_chk CHECK (score_percent IS NULL OR score_percent BETWEEN 0 AND 100);
ALTER TABLE exam_attempts ADD CONSTRAINT attempt_graded_chk CHECK ((submitted_at IS NULL) = (score_percent IS NULL) AND (submitted_at IS NULL) = (passed IS NULL));

-- instructor money (Rials)
ALTER TABLE instructor_earnings ADD CONSTRAINT earning_status_chk CHECK (status IN ('pending', 'available', 'paid', 'reversed'));
ALTER TABLE instructor_earnings ADD CONSTRAINT earning_kind_chk CHECK (kind IN ('sale', 'clawback'));
ALTER TABLE instructor_earnings ADD CONSTRAINT earning_numbers_chk CHECK (sale_amount >= 0 AND share_percent BETWEEN 0 AND 100 AND ((kind = 'sale' AND amount >= 0) OR (kind = 'clawback' AND amount <= 0)));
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


-- indexes (enrollments.user_id, lessons, earnings and vote counts already have theirs)
CREATE INDEX enrollments_payment_idx ON enrollments (payment_id) WHERE payment_id IS NOT NULL;
CREATE INDEX sections_course_idx ON course_sections (course_id, sort_order);
CREATE INDEX course_instructors_speaker_idx ON course_instructors (speaker_id);
CREATE UNIQUE INDEX certificates_one_per_course ON certificates (course_id, user_id) WHERE course_id IS NOT NULL AND revoked_at IS NULL;


-- ===================== v14: single-answer exams, security log, event organisers =====================
-- identity numbers (same comments the v10 migration adds)
COMMENT ON COLUMN users.national_code_enc IS 'کد ملی, AES-256-GCM, key in app env (PII_KEY)';
COMMENT ON COLUMN users.national_code_hash IS 'HMAC-SHA256 of the 10-digit code: uniqueness + exact lookup';
COMMENT ON COLUMN users.foreign_id_enc IS 'non-Iranian ID / passport, AES-256-GCM';
COMMENT ON COLUMN users.foreign_id_hash IS 'HMAC-SHA256 of the uppercased ID';

-- exactly one right option per question
CREATE UNIQUE INDEX exam_options_one_correct ON exam_options (question_id) WHERE is_correct;

-- failed logins, lockouts, CSRF / origin / permission failures. The API counts failures here for
-- account and IP lockouts, and admins review it (GET /api/admin/security/*). Append-only for the app role.
CREATE TABLE security_events (
  id BIGSERIAL PRIMARY KEY,
  event_type VARCHAR(40) NOT NULL,          -- login_failed | otp_failed | login_success | account_locked | ip_blocked | unlocked | refresh_invalid | csrf_failed | origin_blocked | forbidden | admin_ip_blocked | http_blocked | password_changed | password_reset
  user_id BIGINT REFERENCES users (id),
  target VARCHAR(255),                      -- phone / email that was tried (the account may not exist)
  ip VARCHAR(45),
  user_agent VARCHAR(300),
  path VARCHAR(300),
  details JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX security_events_type_time_idx ON security_events (event_type, created_at DESC);
CREATE INDEX security_events_target_idx ON security_events (target, created_at DESC) WHERE target IS NOT NULL;
CREATE INDEX security_events_ip_idx ON security_events (ip, created_at DESC);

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
