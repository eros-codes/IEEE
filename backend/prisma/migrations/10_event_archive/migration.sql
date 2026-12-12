-- v18 → v19: archiving events. An event with history (registrations, payments, certificates…) can't be deleted;
-- archiving hides it from the site and the panel's default list and keeps all of that. Events without history are
-- deleted instead (no schema change needed for that).
ALTER TABLE "events" ADD COLUMN "archived_at" TIMESTAMPTZ(6);
