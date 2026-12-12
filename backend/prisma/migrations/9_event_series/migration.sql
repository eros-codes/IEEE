-- v17 → v18: series whose later parts have no date yet (five talks, only the first one scheduled).
-- planned_sessions: how many parts the series will have. series_open is kept by the API from the sessions on every save,
-- like starts_at / ends_at: true while fewer parts are scheduled than planned, so the event isn't over after its last
-- scheduled session.
ALTER TABLE "events" ADD COLUMN "planned_sessions" INTEGER;
ALTER TABLE "events" ADD COLUMN "series_open" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "events" ADD CONSTRAINT "events_planned_sessions_chk" CHECK ("planned_sessions" IS NULL OR "planned_sessions" BETWEEN 2 AND 100);
ALTER TABLE "events" ADD CONSTRAINT "events_series_open_chk" CHECK (NOT "series_open" OR "planned_sessions" IS NOT NULL);
