# Changelog

All notable changes to this project. Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versions follow
[Semantic Versioning](https://semver.org/) once the site is launched.

## [Unreleased]

### Fixed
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
- `npm run db:content -w backend`: real site content shipped with the repo (`backend/prisma/content.ts`): the
  Harekat 1405 and Science Night 1405 news posts with their albums, and the Science Night best-booth achievement.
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
- The frontend loads data through TanStack Query (`lib/query.ts`) instead of `useEffect` + `useState`.
- The events and elections controllers are HTTP-only; their rules live in services.
