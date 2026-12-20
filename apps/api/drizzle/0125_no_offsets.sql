-- #1230: no more « Compenser ». Everything entered counts in the refund,
-- both ways, at once: an offset only settled the same amount on each side,
-- so undoing them all leaves every person's net as it was, and the items
-- they settled are open again.

-- The balance checks of an offset go first: deleting their repayments must
-- leave no deferred check pending before the tables change below.
DROP TRIGGER "receivable_payments_offset_balanced_insert" ON "receivable_payments";--> statement-breakpoint
DROP TRIGGER "receivable_payments_offset_balanced_update" ON "receivable_payments";--> statement-breakpoint
DROP TRIGGER "receivable_payments_offset_balanced_delete" ON "receivable_payments";--> statement-breakpoint
DROP TRIGGER "receivable_offsets_balanced" ON "receivable_offsets";--> statement-breakpoint
DROP FUNCTION "receivable_offsets_balanced"();--> statement-breakpoint
DROP FUNCTION "receivable_offset_check"(uuid);--> statement-breakpoint
-- Existing rows: every offset is undone with its repayments on both sides,
-- each user's as that user (row-level security holds for the migrate role
-- too, unless it is a superuser).
DO $$
  DECLARE
    previous text := current_setting('app.user_id', true);
    uid uuid;
  BEGIN
    FOR uid IN SELECT "id" FROM "users" LOOP
      PERFORM set_config('app.user_id', uid::text, true);
      DELETE FROM "receivable_payments" WHERE "offset_id" IS NOT NULL;
      DELETE FROM "receivable_offsets";
    END LOOP;
    PERFORM set_config('app.user_id', coalesce(previous, ''), true);
  END
$$;--> statement-breakpoint
ALTER TABLE "receivable_payments" DROP CONSTRAINT "receivable_payments_offset_without_transaction";--> statement-breakpoint
ALTER TABLE "receivable_payments" DROP CONSTRAINT "receivable_payments_mirrored_alone";--> statement-breakpoint
DROP TABLE "receivable_offsets" CASCADE;--> statement-breakpoint
ALTER TABLE "receivable_payments" DROP COLUMN "offset_id";--> statement-breakpoint
ALTER TABLE "contacts" DROP COLUMN "always_offset";--> statement-breakpoint
-- A repayment mirrored from the other side of a shared claim (#561) has no
-- transfer of this side's own.
ALTER TABLE "receivable_payments" ADD CONSTRAINT "receivable_payments_mirrored_alone" CHECK (not "receivable_payments"."mirrored" or "receivable_payments"."transaction_id" is null);
