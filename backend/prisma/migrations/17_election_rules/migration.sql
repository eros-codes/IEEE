-- v25 → v26: who may vote in each election (an admin's choice per election), and education fixed once a membership
-- is approved, so a voter can't move to an eligible faculty by editing their profile.
-- Empty lists / NULL years: no condition of that kind. A faculty or major condition only matches University of Tabriz
-- students (only they have faculty_id / a chosen faculty).
ALTER TABLE "elections" ADD COLUMN "voter_faculty_ids" BIGINT[] NOT NULL DEFAULT '{}';
ALTER TABLE "elections" ADD COLUMN "voter_major_ids" BIGINT[] NOT NULL DEFAULT '{}';
ALTER TABLE "elections" ADD COLUMN "voter_entry_year_min" INTEGER;
ALTER TABLE "elections" ADD COLUMN "voter_entry_year_max" INTEGER;
ALTER TABLE "elections" ADD CONSTRAINT "elections_voter_years_chk"
  CHECK ("voter_entry_year_min" IS NULL OR "voter_entry_year_max" IS NULL OR "voter_entry_year_min" <= "voter_entry_year_max");

-- set when the membership is approved: the faculty, major, entry year and student id can then only be changed by an admin
ALTER TABLE "user_education" ADD COLUMN "verified_at" TIMESTAMPTZ(6);
-- members approved before this version: their education was reviewed with the membership
UPDATE "user_education" ue SET "verified_at" = m."reviewed_at"
  FROM "memberships" m WHERE m."user_id" = ue."user_id" AND m."status" = 'approved';
