-- v26 → v27: a one-time membership fee (set by an admin; a share of it goes to a charity) and the member's RFID card.
-- pending → (approved by an admin) → awaiting_payment → (paid) → approved. With no fee set, approval is enough.
-- cancelled: the fee was refunded; they may apply again.
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_status_chk"
  CHECK ("status" IN ('pending', 'awaiting_payment', 'approved', 'rejected', 'cancelled'));
-- the fee and the charity's percent as they were when the request was approved (a later price change doesn't move them)
ALTER TABLE "memberships" ADD COLUMN "fee" BIGINT;
ALTER TABLE "memberships" ADD COLUMN "charity_percent" SMALLINT;
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_charity_chk" CHECK ("charity_percent" IS NULL OR "charity_percent" BETWEEN 0 AND 100);
ALTER TABLE "memberships" ADD COLUMN "payment_id" BIGINT;
ALTER TABLE "memberships" ADD COLUMN "paid_at" TIMESTAMPTZ(6);
ALTER TABLE "memberships" ADD CONSTRAINT "fk_memberships_payment_id" FOREIGN KEY ("payment_id") REFERENCES "payments"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;
CREATE INDEX "memberships_payment_id_idx" ON "memberships"("payment_id");
-- the RFID card handed to the member (its UID, as the reader shows it in hex)
ALTER TABLE "memberships" ADD COLUMN "card_uid" VARCHAR(32);
ALTER TABLE "memberships" ADD COLUMN "card_issued_at" TIMESTAMPTZ(6);
CREATE UNIQUE INDEX "memberships_card_uid_key" ON "memberships"("card_uid");

ALTER TABLE "payments" DROP CONSTRAINT "payment_purpose_chk";
ALTER TABLE "payments" ADD CONSTRAINT "payment_purpose_chk" CHECK ("purpose" IN ('event', 'course', 'membership'));
