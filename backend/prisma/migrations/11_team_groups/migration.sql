-- v19 → v20: team sections of the admin's own choosing. The team page used to have exactly two fixed sections
-- (team_group = 'council' | 'secretary'); they become rows of team_groups, so a committee, advisors or an earlier
-- year's council is added from the panel. The two existing sections keep their anchors (#council, #secretary),
-- their heading links and their look, and every member keeps its section and order.
CREATE TABLE "team_groups" (
    "id" BIGSERIAL NOT NULL,
    "slug" VARCHAR(60) NOT NULL,
    "name_fa" VARCHAR(100) NOT NULL,
    "name_en" VARCHAR(100),
    "intro_fa" VARCHAR(300),
    "intro_en" VARCHAR(300),
    "link_label_fa" VARCHAR(60),
    "link_label_en" VARCHAR(60),
    "link_url" VARCHAR(500),
    "on_home" BOOLEAN NOT NULL DEFAULT false,
    "compact" BOOLEAN NOT NULL DEFAULT false,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "team_groups_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "team_groups_slug_key" ON "team_groups"("slug");
-- the anchor is part of the page's address: lower-case latin, digits and dashes
ALTER TABLE "team_groups" ADD CONSTRAINT "team_group_slug_chk" CHECK ("slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$');
-- a heading link has both its text and its address, or neither
ALTER TABLE "team_groups" ADD CONSTRAINT "team_group_link_chk" CHECK (("link_label_fa" IS NULL) = ("link_url" IS NULL));

INSERT INTO "team_groups" ("slug", "name_fa", "name_en", "link_label_fa", "link_label_en", "link_url", "on_home", "compact", "sort_order") VALUES
    ('council',   'شورای مرکزی', 'Central council', 'انتخابات', 'Elections',       '/elections', true,  false, 0),
    ('secretary', 'دبیرها',      'Secretaries',     'دبیر شو',  'Become a secretary', '/contact', false, true,  1);

ALTER TABLE "team_members" ADD COLUMN "group_id" BIGINT;
UPDATE "team_members" m SET "group_id" = g."id" FROM "team_groups" g WHERE g."slug" = m."team_group";
ALTER TABLE "team_members" ALTER COLUMN "group_id" SET NOT NULL;
ALTER TABLE "team_members" DROP CONSTRAINT "team_group_chk";
ALTER TABLE "team_members" DROP COLUMN "team_group";

-- a section with members can't be deleted (move or delete its members first)
ALTER TABLE "team_members" ADD CONSTRAINT "fk_team_members_group_id" FOREIGN KEY ("group_id") REFERENCES "team_groups"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;
CREATE INDEX "team_members_group_id_sort_order_idx" ON "team_members"("group_id", "sort_order");
