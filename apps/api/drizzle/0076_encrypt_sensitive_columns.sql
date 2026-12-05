-- #569 (ADR 0011 option A): the most sensitive columns are encrypted by the
-- API with a server-side key (AES-256-GCM, `common/encryption/`). Postgres
-- only holds `enc:v1:<key id>:…`. Existing rows are encrypted right after
-- the migrations by `database/encryption-sweep.ts` (migrate.ts), which then
-- validates the checks below; until then they apply to new writes only.
ALTER TABLE "crypto_wallet_keys" DROP CONSTRAINT "crypto_wallet_keys_public_key_unique";--> statement-breakpoint
ALTER TABLE "web_push_keys" DROP CONSTRAINT "web_push_keys_base64url";--> statement-breakpoint
ALTER TABLE "crypto_wallet_keys" ALTER COLUMN "public_key" SET DATA TYPE text;--> statement-breakpoint
-- A contact's words become one encrypted JSON list.
ALTER TABLE "contacts" ALTER COLUMN "match_labels" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "contacts" ALTER COLUMN "match_labels" SET DATA TYPE text USING array_to_json("match_labels")::text;--> statement-breakpoint
-- A key stays unique per user through a keyed hash of it (blind index). The
-- existing rows get a unique placeholder that the sweep replaces.
ALTER TABLE "crypto_wallet_keys" ADD COLUMN "public_key_hash" char(64);--> statement-breakpoint
UPDATE "crypto_wallet_keys" SET "public_key_hash" = encode(sha256(convert_to('placeholder ' || "id"::text, 'UTF8')), 'hex');--> statement-breakpoint
ALTER TABLE "crypto_wallet_keys" ALTER COLUMN "public_key_hash" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "crypto_wallet_keys" ADD CONSTRAINT "crypto_wallet_keys_public_key_unique" UNIQUE("user_id","public_key_hash");--> statement-breakpoint
-- The hash is 64 hex digits.
ALTER TABLE "crypto_wallet_keys" ADD CONSTRAINT "crypto_wallet_keys_public_key_hash_hex" CHECK ("crypto_wallet_keys"."public_key_hash" ~ '^[0-9a-f]{64}$');--> statement-breakpoint
ALTER TABLE "web_push_keys" ADD CONSTRAINT "web_push_keys_base64url" CHECK ("web_push_keys"."public_key" ~ '^[A-Za-z0-9_-]{80,100}$');--> statement-breakpoint
-- Every encrypted column holds ciphertext only, never clear text.
ALTER TABLE "crypto_wallet_keys" ADD CONSTRAINT "crypto_wallet_keys_public_key_encrypted" CHECK ("public_key" LIKE 'enc:v1:%') NOT VALID;--> statement-breakpoint
ALTER TABLE "web_push_keys" ADD CONSTRAINT "web_push_keys_private_key_encrypted" CHECK ("private_key" LIKE 'enc:v1:%') NOT VALID;--> statement-breakpoint
ALTER TABLE "contacts" ADD CONSTRAINT "contacts_match_labels_encrypted" CHECK ("match_labels" LIKE 'enc:v1:%') NOT VALID;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_note_encrypted" CHECK ("note" IS NULL OR "note" LIKE 'enc:v1:%') NOT VALID;--> statement-breakpoint
ALTER TABLE "receivables" ADD CONSTRAINT "receivables_note_encrypted" CHECK ("note" IS NULL OR "note" LIKE 'enc:v1:%') NOT VALID;--> statement-breakpoint
ALTER TABLE "receivables" ADD CONSTRAINT "receivables_forgiven_note_encrypted" CHECK ("forgiven_note" IS NULL OR "forgiven_note" LIKE 'enc:v1:%') NOT VALID;--> statement-breakpoint
ALTER TABLE "receivable_payments" ADD CONSTRAINT "receivable_payments_note_encrypted" CHECK ("note" IS NULL OR "note" LIKE 'enc:v1:%') NOT VALID;--> statement-breakpoint
ALTER TABLE "shared_claims" ADD CONSTRAINT "shared_claims_dispute_note_encrypted" CHECK ("dispute_note" IS NULL OR "dispute_note" LIKE 'enc:v1:%') NOT VALID;--> statement-breakpoint
ALTER TABLE "crypto_holdings" ADD CONSTRAINT "crypto_holdings_note_encrypted" CHECK ("note" IS NULL OR "note" LIKE 'enc:v1:%') NOT VALID;--> statement-breakpoint
ALTER TABLE "balance_snapshots" ADD CONSTRAINT "balance_snapshots_note_encrypted" CHECK ("note" IS NULL OR "note" LIKE 'enc:v1:%') NOT VALID;--> statement-breakpoint
ALTER TABLE "envelope_movements" ADD CONSTRAINT "envelope_movements_note_encrypted" CHECK ("note" IS NULL OR "note" LIKE 'enc:v1:%') NOT VALID;--> statement-breakpoint
ALTER TABLE "budgets" ADD CONSTRAINT "budgets_note_encrypted" CHECK ("note" IS NULL OR "note" LIKE 'enc:v1:%') NOT VALID;--> statement-breakpoint
ALTER TABLE "month_closes" ADD CONSTRAINT "month_closes_notes_encrypted" CHECK ("notes" IS NULL OR "notes" LIKE 'enc:v1:%') NOT VALID;--> statement-breakpoint
ALTER TABLE "recurring_items" ADD CONSTRAINT "recurring_items_notes_encrypted" CHECK ("notes" IS NULL OR "notes" LIKE 'enc:v1:%') NOT VALID;
