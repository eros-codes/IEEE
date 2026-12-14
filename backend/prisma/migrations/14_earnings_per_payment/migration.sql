-- v22 → v23: an instructor's share belongs to a payment, not to an enrollment. A student who was refunded and buys
-- the course again keeps the same enrollment row; keyed by enrollment, the second sale found the first (reversed)
-- share and made nothing, so the instructor was never paid for it. The enrollment keeps its own index for lookups.
ALTER TABLE instructor_earnings DROP CONSTRAINT instructor_earnings_enrollment_speaker_kind_key;
ALTER TABLE instructor_earnings ADD CONSTRAINT instructor_earnings_payment_speaker_kind_key UNIQUE (payment_id, speaker_id, kind);
CREATE INDEX instructor_earnings_enrollment_id_idx ON instructor_earnings (enrollment_id);
