-- #1865 a captured payment that was maybe declined: paid again at once, or
-- absent from a statement that covers its day; « kept » once the owner said it
-- was paid. Every existing row starts without a doubt: none changes.
CREATE TYPE "public"."declined_doubt" AS ENUM('paid_again', 'not_at_bank', 'kept');--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "declined_doubt" "declined_doubt";--> statement-breakpoint
CREATE INDEX "transactions_declined_doubt_idx" ON "transactions" USING btree ("booking_date") WHERE "transactions"."declined_doubt" in ('paid_again', 'not_at_bank');--> statement-breakpoint
-- Only a captured payment may have been declined.
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_declined_doubt_only_captured" CHECK ("transactions"."declined_doubt" is null or "transactions"."capture_source" is not null);