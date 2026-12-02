-- v11 → v12 (phase 3: events, registration, payments, certificates)
-- 1) CHECKs for values that were only described in comments
-- 2) payments: masked card number and gateway fee from the verify response
-- 3) indexes for capacity counts, payment callbacks, staff lookups and hold expiry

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
ALTER TABLE payments ADD COLUMN card_pan_masked VARCHAR(20); -- e.g. 502229******5995, from verify
ALTER TABLE payments ADD COLUMN fee BIGINT;                  -- gateway fee, from verify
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
