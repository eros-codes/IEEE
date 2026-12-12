# Changelog

All notable changes to this project. Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versions follow
[Semantic Versioning](https://semver.org/) once the site is launched.

## [Unreleased]

### Fixed
- English landing: the console error "Encountered a script tag while rendering React component" on switching to
  English. The script that marks the page English before the first paint moved from the /en layout (React never runs
  a `<script>` it renders on the client) to the root layout's `<head>`, where it checks the path.
- The real content in `db:content` (YOL, IEEE Day, Harekat, Science Night) has English titles and summaries, so it
  shows on /en, which only lists items with English text. On a database loaded earlier, the seed fills in the
  English fields that are still empty and leaves anything typed in the panel alone.
- UI tests: the site's data cache is cleared with every fresh test database, so pages no longer show rows left
  over from an earlier run.
- `db:migrate` now regenerates the Prisma client after applying migrations, and `test:e2e` regenerates it
  before running. After pulling a schema change without `npm install`, the stale client used to reject the new
  columns (`Unknown argument registrationRequired`). Open entry is now set only by an explicit
  `registrationRequired = false`, so a row read without that column can't refuse registrations.
- Replaced or deleted pictures (covers, pictures in posts, logos, team photos), magazine PDFs and podcast audio
  used to stay online at their old address. An hourly sweep now deletes uploads nothing refers to any more
  (`FileGc`; `npm run files:gc -w backend -- --dry-run` / `--now`). Files younger than 24 hours are kept.
- Home page: a featured news post stays in the big slot until another post is featured or the flag is removed;
  it used to drop off once four newer posts were published.
- Profile pictures are re-encoded like every other published image (512px square WebP, EXIF dropped): the
  uploaded file used to be published as it was, so a phone photo exposed the GPS position where it was taken.
  A file that only looks like an image (valid magic bytes, broken pixel data) is now refused with `bad_image`.
- Payouts: two parallel "create payout" requests can no longer put the same sales in two payouts; paying and
  cancelling a draft can't race; a refund on a sale inside a draft becomes a clawback on the next payout.
- Exams: the answer key is shown only after passing or after the last attempt, not after a failed attempt.
- Sessions: two tabs refreshing at once no longer log the person out (`409 refresh_raced`, retried by the site).
- Public pages: an API outage at build time no longer bakes empty pages into the ISR cache; they're rendered per
  request instead, and an outage at runtime shows a 503 page instead of an empty one.
- SMS are sent after the database transaction commits (and through the queue with Redis), never inside it.
- Production: the site's server-side requests to the API declare HTTPS, so pages render behind `FORCE_HTTPS`.
- Elections: publishing results is conditional, so two admins can't both mark winners.
- `backend/Dockerfile` referenced a workspace that no longer exists.

### Added
- Removing events. **Delete** (panel → event → "بایگانی و حذف") for an event that has gathered nothing: no
  registrations, certificates, submissions, scores or attendance. Its sessions, form, speakers, sponsors, staff and
  own discount codes go with it; news posts and albums about it stay, unlinked; the audit log keeps who did it.
  Anything with history can't be deleted (`409 event_has_history`, with the counts) and is **archived** instead
  (migration `10_event_archive`): once over, cancelled or never published, it leaves the site (page, lists, search,
  sitemap, album links) and the panel's list ("بایگانی" tab), keeps registrations, payments and certificate checks,
  and can be brought back. People who registered still see their ticket, without a link.
- Series (migration `9_event_series`): "سری چندقسمتی" and the number of parts in the event editor. Until every part
  has a session the event is in progress, not over: it stays under upcoming/ongoing, the site writes "قسمت ۱ از ۵
  برگزار شد" and "زمان قسمت بعد اعلام می‌شود", and the event page lists the parts still to come. Registration,
  certificates, discount targets and the admin dashboard follow the same rule (`events/series.ts`). YOL is a
  series of 5 parts; `db:content` turns the YOL event already in a database into one.
- Event lists and the home page are ordered by the next session (a series waiting for a date goes last). The big
  card on the home page goes to an event with a session running now, else a featured one, else the soonest. The
  latest event held closes the list when there's room, and is shown alone when nothing is coming up.
- Open-entry events (migration `8_walk_in_events`): "ورود آزاد، بدون ثبت‌نام" in the event editor. The site shows
  the time and place instead of a registration box and the API refuses registrations (`registration_walk_in`).
- The event page lists the news posts written about the event and its photo albums ("گزارش‌ها و عکس‌ها").
- `npm run db:content -w backend`: real site content shipped with the repo (`backend/prisma/content.ts`): the
  Harekat 1405 and Science Night 1405 news posts with their albums, the Science Night best-booth achievement, and
  the YOL talk series (open-entry event, first session with its speaker, report and album), and IEEE Day 2025
  (the celebration held with the Sahand University of Technology branch: event, report and album).
  Pictures go through the same pipeline as admin uploads; items that already exist are skipped.
- Indexes for every foreign key (migration `7_fk_indexes`); `npm run db:drift` checks schema and migrations agree.
- RBAC cache invalidation across API instances (Redis pub/sub).
- Request ids (`X-Request-Id`), JSON logs, an access log, `/api/health/live` and `/api/health/ready`.
- Docker images for the site and the API, `deploy/docker-compose.prod.yml`, `ops/backup.sh` / `ops/restore.sh`,
  `OPERATIONS.md`.
- The API contract: `backend/openapi.json` generated from the code, the frontend's request types generated from it,
  and a check that both are current.
- ESLint (flat config) and Prettier for every workspace, CI (GitHub Actions), commit conventions, `CONTRIBUTING.md`.

### Changed
- A cancelled event is no longer listed as upcoming or ongoing: it goes with the past events whatever its date, and
  its own page still says it was cancelled. Editing, archiving or deleting an event also refreshes the gallery
  pages, which link to it.
- Home page (fa and en): the row of figures under the hero buttons (founding year, members, events held, awards)
  is gone. The About and Partnership pages still show them.
- The frontend loads data through TanStack Query (`lib/query.ts`) instead of `useEffect` + `useState`.
- The events and elections controllers are HTTP-only; their rules live in services.
