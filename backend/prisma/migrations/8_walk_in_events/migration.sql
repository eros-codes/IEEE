-- v16 → v17: events anyone can walk into (a seminar with free entry): no registration, no registration box.
-- Existing events keep requiring registration.
ALTER TABLE "events" ADD COLUMN "registration_required" BOOLEAN NOT NULL DEFAULT true;
