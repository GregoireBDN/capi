-- #839 (ADR 0011 B2, after #746): the last copies of labels and names move
-- under each user's own key (`ut:v1:`): a subscription's name and merchant,
-- the rules' words and merchants, a closed month's report, an import's
-- preview, the manual entry a bank row absorbed, a wallet key's label and a
-- payslip's employer (until now under the server's key, #569). Existing
-- rows are moved by the user's next request that holds the key
-- (`database/text-sweep.ts`): every user is marked as not moved at the end,
-- so that request sweeps these columns too.
--
-- A ciphertext is longer than the clear text: the lengths become checks
-- that hold while the text is clear (the API checks them before encrypting).
ALTER TABLE "categorization_rules" ALTER COLUMN "label_pattern" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "categorization_rules" ALTER COLUMN "merchant" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "recurring_items" ALTER COLUMN "merchant_key" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "recurring_items" ALTER COLUMN "name" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "crypto_wallet_keys" ALTER COLUMN "label" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "recurring_items" ADD COLUMN "merchant_key_index" char(64);--> statement-breakpoint
ALTER TABLE "recurring_items" ADD COLUMN "expected_raw_label" text;--> statement-breakpoint
ALTER TABLE "recurring_items" ADD COLUMN "expected_merchant" text;--> statement-breakpoint
-- One item per account, merchant and direction: by the merchant's keyed
-- hash once it is under the user's key, by the merchant while it is clear.
ALTER TABLE "recurring_items" DROP CONSTRAINT "recurring_items_account_merchant_direction_unique";--> statement-breakpoint
CREATE UNIQUE INDEX "recurring_items_account_merchant_direction_unique" ON "recurring_items" USING btree ("account_id",coalesce("merchant_key_index", "merchant_key"),"direction");--> statement-breakpoint
ALTER TABLE "categorization_rules" ADD CONSTRAINT "categorization_rules_label_pattern_length" CHECK ("label_pattern" LIKE 'ut:v1:%' OR char_length("label_pattern") <= 255);--> statement-breakpoint
ALTER TABLE "categorization_rules" ADD CONSTRAINT "categorization_rules_merchant_length" CHECK ("merchant" IS NULL OR "merchant" LIKE 'ut:v1:%' OR char_length("merchant") <= 255);--> statement-breakpoint
ALTER TABLE "recurring_items" ADD CONSTRAINT "recurring_items_merchant_key_length" CHECK ("merchant_key" LIKE 'ut:v1:%' OR char_length("merchant_key") <= 255);--> statement-breakpoint
ALTER TABLE "recurring_items" ADD CONSTRAINT "recurring_items_name_length" CHECK ("name" LIKE 'ut:v1:%' OR char_length("name") <= 255);--> statement-breakpoint
ALTER TABLE "crypto_wallet_keys" ADD CONSTRAINT "crypto_wallet_keys_label_length" CHECK ("label" IS NULL OR "label" LIKE 'ut:v1:%' OR char_length("label") <= 100);--> statement-breakpoint
-- The merchant's keyed hash: 64 hex characters, carried by an encrypted
-- merchant always, by a clear one never.
ALTER TABLE "recurring_items" ADD CONSTRAINT "recurring_items_merchant_key_index_hex" CHECK ("merchant_key_index" IS NULL OR "merchant_key_index" ~ '^[0-9a-f]{64}$');--> statement-breakpoint
ALTER TABLE "recurring_items" ADD CONSTRAINT "recurring_items_merchant_key_index_with_encrypted_key" CHECK (("merchant_key_index" IS NOT NULL) = ("merchant_key" LIKE 'ut:v1:%'));--> statement-breakpoint
-- The name's copies for the expected charges (#661) are under the user's
-- key, and only beside a name under it.
ALTER TABLE "recurring_items" ADD CONSTRAINT "recurring_items_expected_copies_encrypted" CHECK (("expected_raw_label" IS NULL OR ("expected_raw_label" LIKE 'ut:v1:%' AND "name" LIKE 'ut:v1:%')) AND ("expected_merchant" IS NULL OR ("expected_merchant" LIKE 'ut:v1:%' AND "name" LIKE 'ut:v1:%')));--> statement-breakpoint
-- A name written without its copies drops the old ones: an expected charge
-- never carries a name the item no longer has.
CREATE FUNCTION recurring_items_drop_stale_copies() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.name IS DISTINCT FROM OLD.name
     AND NEW.expected_raw_label IS NOT DISTINCT FROM OLD.expected_raw_label THEN
    NEW.expected_raw_label := NULL;
  END IF;
  IF NEW.name IS DISTINCT FROM OLD.name
     AND NEW.expected_merchant IS NOT DISTINCT FROM OLD.expected_merchant THEN
    NEW.expected_merchant := NULL;
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER "recurring_items_drop_stale_copies" BEFORE UPDATE OF "name" ON "recurring_items" FOR EACH ROW EXECUTE FUNCTION recurring_items_drop_stale_copies();--> statement-breakpoint
-- The employer, under the server's key until now (#569), may be under the
-- user's key too.
ALTER TABLE "payslips" DROP CONSTRAINT "payslips_employer_encrypted";--> statement-breakpoint
ALTER TABLE "payslips" ADD CONSTRAINT "payslips_employer_encrypted" CHECK ("employer" LIKE 'enc:v1:%' OR "employer" LIKE 'ut:v1:%') NOT VALID;--> statement-breakpoint
-- Once a user is moved, these columns hold `ut:v1:` only (a `jsonb` one: a
-- JSON string holding it), whoever writes (`refuse_clear_user_text`).
DROP TRIGGER "transactions_user_text" ON "transactions";--> statement-breakpoint
CREATE TRIGGER "transactions_user_text" BEFORE INSERT OR UPDATE OF "raw_label", "merchant", "note", "absorbed_manual" ON "transactions" FOR EACH ROW EXECUTE FUNCTION refuse_clear_user_text('raw_label', 'merchant', 'note', 'absorbed_manual');--> statement-breakpoint
DROP TRIGGER "crypto_wallet_keys_user_text" ON "crypto_wallet_keys";--> statement-breakpoint
CREATE TRIGGER "crypto_wallet_keys_user_text" BEFORE INSERT OR UPDATE OF "public_key", "label" ON "crypto_wallet_keys" FOR EACH ROW EXECUTE FUNCTION refuse_clear_user_text('public_key', 'label');--> statement-breakpoint
DROP TRIGGER "month_closes_user_text" ON "month_closes";--> statement-breakpoint
CREATE TRIGGER "month_closes_user_text" BEFORE INSERT OR UPDATE OF "notes", "report" ON "month_closes" FOR EACH ROW EXECUTE FUNCTION refuse_clear_user_text('notes', 'report');--> statement-breakpoint
DROP TRIGGER "recurring_items_user_text" ON "recurring_items";--> statement-breakpoint
CREATE TRIGGER "recurring_items_user_text" BEFORE INSERT OR UPDATE OF "notes", "name", "merchant_key", "expected_raw_label", "expected_merchant" ON "recurring_items" FOR EACH ROW EXECUTE FUNCTION refuse_clear_user_text('notes', 'name', 'merchant_key', 'expected_raw_label', 'expected_merchant');--> statement-breakpoint
CREATE TRIGGER "categorization_rules_user_text" BEFORE INSERT OR UPDATE OF "label_pattern", "merchant" ON "categorization_rules" FOR EACH ROW EXECUTE FUNCTION refuse_clear_user_text('label_pattern', 'merchant');--> statement-breakpoint
CREATE TRIGGER "imports_user_text" BEFORE INSERT OR UPDATE OF "preview" ON "imports" FOR EACH ROW EXECUTE FUNCTION refuse_clear_user_text('preview');--> statement-breakpoint
CREATE TRIGGER "payslips_user_text" BEFORE INSERT OR UPDATE OF "employer" ON "payslips" FOR EACH ROW EXECUTE FUNCTION refuse_clear_user_text('employer');--> statement-breakpoint
-- Every moved user moves again at their next request with the key, these
-- columns included (what is under their key already stays as it is).
UPDATE "user_keys" SET "text_encrypted_at" = NULL;
