-- #1017 payments captured on the phone, « À confirmer »: how a manual row
-- was captured, its inbox flag, the sender's key (one row per key), the card
-- name (under the user's key) and a foreign amount kept as typed. A new
-- access-token scope `capture` reaches `POST /api/capture` only; an OAuth
-- grant never holds it (compared as text: a value added to an enum cannot
-- be used in the same transaction). Existing rows: no capture, not waiting.
CREATE TYPE "public"."capture_source" AS ENUM('apple_pay', 'dictation', 'screenshot', 'photo', 'claude');--> statement-breakpoint
ALTER TYPE "public"."access_token_scope" ADD VALUE 'capture';--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "capture_source" "capture_source";--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "to_confirm" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "capture_key" varchar(100);--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "capture_card" text;--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "captured_amount" numeric(14, 3);--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "captured_currency" varchar(3);--> statement-breakpoint
CREATE INDEX "transactions_to_confirm_idx" ON "transactions" USING btree ("booking_date") WHERE "transactions"."to_confirm";--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_capture_key_unique" UNIQUE("user_id","capture_key");--> statement-breakpoint
ALTER TABLE "oauth_authorization_codes" ADD CONSTRAINT "oauth_authorization_codes_scope_read_or_write" CHECK ("oauth_authorization_codes"."scope"::text in ('read', 'write'));--> statement-breakpoint
ALTER TABLE "oauth_grants" ADD CONSTRAINT "oauth_grants_scope_read_or_write" CHECK ("oauth_grants"."scope"::text in ('read', 'write'));--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_capture_only_manual" CHECK ("transactions"."capture_source" is null or "transactions"."manual");--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_to_confirm_only_captured" CHECK (not "transactions"."to_confirm" or "transactions"."capture_source" is not null);--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_capture_key_form" CHECK ("transactions"."capture_key" is null or ("transactions"."capture_source" is not null and "transactions"."capture_key" ~ '^[A-Za-z0-9_.:-]{8,100}$'));--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_captured_foreign_complete" CHECK (("transactions"."captured_amount" is null) = ("transactions"."captured_currency" is null));--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_captured_foreign_form" CHECK ("transactions"."captured_currency" is null or ("transactions"."capture_source" is not null and "transactions"."captured_currency" ~ '^[A-Z]{3}$' and "transactions"."captured_currency" <> 'EUR' and "transactions"."captured_amount" <> 0));