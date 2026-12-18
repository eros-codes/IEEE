-- v33 → v34: member tiers. Every membership has an activity tier (blue → silver → gold) that an admin sets, with the
-- reason, kept as a history (later, points from tasks will set it the same way, with source 'points'). Graduate
-- members (master's or PhD, from the education fixed at approval) are recognised from their education, not stored.
-- Each tier, and being a graduate, has a percent off courses and events (site_settings membership.tier_discount.*),
-- taken off the member price; an event or a course can opt out. A registration or an enrollment records the tier
-- discount it got, so the invoice says why the amount is what it is.
ALTER TABLE "memberships" ADD COLUMN "tier" VARCHAR(10) NOT NULL DEFAULT 'blue';
ALTER TABLE "memberships" ADD COLUMN "tier_changed_at" TIMESTAMPTZ(6);
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_tier_check" CHECK ("tier" IN ('blue', 'silver', 'gold'));

CREATE TABLE "membership_tier_changes" (
  "id"            BIGSERIAL PRIMARY KEY,
  "membership_id" BIGINT NOT NULL,
  "from_tier"     VARCHAR(10) NOT NULL,
  "to_tier"       VARCHAR(10) NOT NULL,
  -- who decided: 'admin' now; 'points' once tasks exist
  "source"        VARCHAR(20) NOT NULL DEFAULT 'admin',
  "reason"        VARCHAR(500) NOT NULL,
  "actor_id"      BIGINT,
  "created_at"    TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "fk_membership_tier_changes_membership_id" FOREIGN KEY ("membership_id") REFERENCES "memberships"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
  CONSTRAINT "fk_membership_tier_changes_actor_id" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION
);
CREATE INDEX "membership_tier_changes_membership_idx" ON "membership_tier_changes"("membership_id", "created_at");
CREATE INDEX "membership_tier_changes_actor_id_idx" ON "membership_tier_changes"("actor_id");

ALTER TABLE "events" ADD COLUMN "tier_discount" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "courses" ADD COLUMN "tier_discount" BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE "event_registrations" ADD COLUMN "member_tier" VARCHAR(10);
ALTER TABLE "event_registrations" ADD COLUMN "tier_off" BIGINT;
ALTER TABLE "enrollments" ADD COLUMN "member_tier" VARCHAR(10);
ALTER TABLE "enrollments" ADD COLUMN "tier_off" BIGINT;
