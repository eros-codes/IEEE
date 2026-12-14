-- v23 → v24: when a student was shown an exam's answer key (they had used all their attempts). Raising the exam's
-- attempt limit later must not give that student another attempt: they would take it with the answers in hand.
ALTER TABLE exam_attempts ADD COLUMN key_shown_at TIMESTAMPTZ(6);
