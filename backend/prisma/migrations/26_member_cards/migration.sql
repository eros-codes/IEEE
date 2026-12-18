-- v34 → v35: printed membership cards. A member uploads a passport-style photo (kept in private storage) and an
-- admin approves it. An admin then issues the card: it gets a serial (the color's prefix and five digits), the data
-- printed on it is kept as it was printed (name, major, student id, photo, the domain in its QR and notice, the
-- validity date), and front/back PNGs are rendered for the printer. A member has at most one active card; issuing a
-- new one revokes the old, and a revoked card says so when its QR is scanned. The card's chip (memberships.card_uid)
-- stays on the membership, as the door lock knows it.
ALTER TABLE "memberships" ADD COLUMN "card_photo_key" VARCHAR(200);
ALTER TABLE "memberships" ADD COLUMN "card_photo_status" VARCHAR(10);
ALTER TABLE "memberships" ADD COLUMN "card_photo_note" VARCHAR(300);
ALTER TABLE "memberships" ADD COLUMN "card_photo_at" TIMESTAMPTZ(6);
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_card_photo_status_check" CHECK ("card_photo_status" IS NULL OR "card_photo_status" IN ('pending', 'approved', 'rejected'));

CREATE TABLE "membership_cards" (
  "id"            BIGSERIAL PRIMARY KEY,
  "membership_id" BIGINT NOT NULL,
  "serial"        VARCHAR(12) NOT NULL,
  -- the card's color when printed: gold, graduate (emerald), silver or blue
  "kind"          VARCHAR(10) NOT NULL,
  -- the member's tier when printed (the color can be a graduate's)
  "tier"          VARCHAR(10) NOT NULL,
  "status"        VARCHAR(10) NOT NULL DEFAULT 'active',
  "valid_until"   DATE NOT NULL,
  "domain"        VARCHAR(200) NOT NULL,
  "name_fa"       VARCHAR(200) NOT NULL,
  "major_fa"      VARCHAR(200),
  "student_id"    VARCHAR(30),
  "photo_key"     VARCHAR(200) NOT NULL,
  "issued_by"     BIGINT,
  "issued_at"     TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "revoked_at"    TIMESTAMPTZ(6),
  "revoked_by"    BIGINT,
  "revoke_reason" VARCHAR(300),
  CONSTRAINT "membership_cards_status_check" CHECK ("status" IN ('active', 'revoked')),
  CONSTRAINT "fk_membership_cards_membership_id" FOREIGN KEY ("membership_id") REFERENCES "memberships"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
  CONSTRAINT "fk_membership_cards_issued_by" FOREIGN KEY ("issued_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION,
  CONSTRAINT "fk_membership_cards_revoked_by" FOREIGN KEY ("revoked_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION
);
CREATE UNIQUE INDEX "membership_cards_serial_key" ON "membership_cards"("serial");
CREATE INDEX "membership_cards_membership_idx" ON "membership_cards"("membership_id", "status");
CREATE INDEX "membership_cards_issued_by_idx" ON "membership_cards"("issued_by");
CREATE INDEX "membership_cards_revoked_by_idx" ON "membership_cards"("revoked_by");
