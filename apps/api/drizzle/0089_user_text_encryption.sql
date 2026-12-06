-- #746 (ADR 0011 B2): labels, merchants, notes, contact names and words,
-- envelope names and wallet keys move under each user's own data key
-- (`ut:v1:…`), written by the API while a request holds the key. Existing
-- rows are re-encrypted by the user's first request that holds it
-- (`database/text-sweep.ts`); until then they stay as they are (clear
-- labels and names, `enc:v1:` notes, words and wallet keys).
--
-- The view reads the merchant: it is dropped and made again around the
-- type change, with the same definition.
DROP VIEW "public"."transaction_lines";--> statement-breakpoint
DROP INDEX "contacts_name_unique";--> statement-breakpoint
-- A ciphertext is longer than the clear text: the lengths become checks
-- that hold while the text is clear (the API checks them before encrypting).
ALTER TABLE "transactions" ALTER COLUMN "merchant" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "contacts" ALTER COLUMN "name" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "envelopes" ALTER COLUMN "name" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_merchant_length" CHECK ("merchant" IS NULL OR "merchant" LIKE 'ut:v1:%' OR char_length("merchant") <= 255);--> statement-breakpoint
ALTER TABLE "contacts" ADD CONSTRAINT "contacts_name_length" CHECK ("name" LIKE 'ut:v1:%' OR char_length("name") <= 60);--> statement-breakpoint
ALTER TABLE "envelopes" ADD CONSTRAINT "envelopes_name_length" CHECK ("name" LIKE 'ut:v1:%' OR char_length("name") <= 100);--> statement-breakpoint
ALTER TABLE "user_keys" ADD COLUMN "text_encrypted_at" timestamp with time zone;--> statement-breakpoint
-- A contact's name stays unique per user: by its keyed hash once it is
-- under the user's key, by its lowercase while it is clear.
ALTER TABLE "contacts" ADD COLUMN "name_index" char(64);--> statement-breakpoint
ALTER TABLE "contacts" ADD CONSTRAINT "contacts_name_index_hex" CHECK ("name_index" IS NULL OR "name_index" ~ '^[0-9a-f]{64}$');--> statement-breakpoint
-- An encrypted name always carries its hash, a clear one never.
ALTER TABLE "contacts" ADD CONSTRAINT "contacts_name_index_with_encrypted_name" CHECK (("name_index" IS NOT NULL) = ("name" LIKE 'ut:v1:%'));--> statement-breakpoint
CREATE UNIQUE INDEX "contacts_name_unique" ON "contacts" USING btree ("user_id",coalesce("name_index", lower("name")));--> statement-breakpoint
CREATE VIEW "public"."transaction_lines" AS (select t.id, s.id as split_id, t.account_id, t.import_id, t.booking_date, ((case when s.id is null then t.amount_cents else s.amount_cents end) + coalesce(ra.adjust_cents, 0) + (case when (case when s.id is null then t.amount_cents else s.amount_cents end) < 0 then 1 else -1 end) * coalesce(pa.settled_cents, 0))::bigint as amount_cents, case when s.id is null then t.amount_cents else s.amount_cents end as gross_amount_cents, t.raw_label, t.merchant, coalesce(lc.kind, t.kind) as kind, coalesce(s.category_id, t.category_id) as category_id, t.needs_review, (t.is_one_off or t.prepaid_item_id is not null) as is_one_off, t.manual, t.prepaid_item_id, t.paid_by_contact_id from transactions t left join transaction_splits s on s.transaction_id = t.id left join categories lc on lc.id = coalesce(s.category_id, t.category_id) left join (select r.transaction_id, r.split_id, sum(case when r.direction = 'owed_to_me' then r.amount_cents - r.forgiven_cents else r.forgiven_cents end) as adjust_cents from receivables r group by r.transaction_id, r.split_id) ra on ra.transaction_id = t.id and coalesce(ra.split_id, '00000000-0000-0000-0000-000000000000'::uuid) = coalesce(s.id, '00000000-0000-0000-0000-000000000000'::uuid) left join (select transaction_id, split_id, sum(amount_cents) as settled_cents from receivable_payments where transaction_id is not null group by transaction_id, split_id) pa on pa.transaction_id = t.id and coalesce(pa.split_id, '00000000-0000-0000-0000-000000000000'::uuid) = coalesce(s.id, '00000000-0000-0000-0000-000000000000'::uuid));--> statement-breakpoint
ALTER VIEW "transaction_lines" SET (security_invoker = true);--> statement-breakpoint
-- The columns of #569 accept a value under the user's key too.
ALTER TABLE "crypto_wallet_keys" DROP CONSTRAINT "crypto_wallet_keys_public_key_encrypted";--> statement-breakpoint
ALTER TABLE "crypto_wallet_keys" ADD CONSTRAINT "crypto_wallet_keys_public_key_encrypted" CHECK ("public_key" LIKE 'enc:v1:%' OR "public_key" LIKE 'ut:v1:%') NOT VALID;--> statement-breakpoint
ALTER TABLE "contacts" DROP CONSTRAINT "contacts_match_labels_encrypted";--> statement-breakpoint
ALTER TABLE "contacts" ADD CONSTRAINT "contacts_match_labels_encrypted" CHECK ("match_labels" LIKE 'enc:v1:%' OR "match_labels" LIKE 'ut:v1:%') NOT VALID;--> statement-breakpoint
ALTER TABLE "transactions" DROP CONSTRAINT "transactions_note_encrypted";--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_note_encrypted" CHECK ("note" IS NULL OR "note" LIKE 'enc:v1:%' OR "note" LIKE 'ut:v1:%') NOT VALID;--> statement-breakpoint
ALTER TABLE "receivables" DROP CONSTRAINT "receivables_note_encrypted";--> statement-breakpoint
ALTER TABLE "receivables" ADD CONSTRAINT "receivables_note_encrypted" CHECK ("note" IS NULL OR "note" LIKE 'enc:v1:%' OR "note" LIKE 'ut:v1:%') NOT VALID;--> statement-breakpoint
ALTER TABLE "receivables" DROP CONSTRAINT "receivables_forgiven_note_encrypted";--> statement-breakpoint
ALTER TABLE "receivables" ADD CONSTRAINT "receivables_forgiven_note_encrypted" CHECK ("forgiven_note" IS NULL OR "forgiven_note" LIKE 'enc:v1:%' OR "forgiven_note" LIKE 'ut:v1:%') NOT VALID;--> statement-breakpoint
ALTER TABLE "receivable_payments" DROP CONSTRAINT "receivable_payments_note_encrypted";--> statement-breakpoint
ALTER TABLE "receivable_payments" ADD CONSTRAINT "receivable_payments_note_encrypted" CHECK ("note" IS NULL OR "note" LIKE 'enc:v1:%' OR "note" LIKE 'ut:v1:%') NOT VALID;--> statement-breakpoint
ALTER TABLE "crypto_holdings" DROP CONSTRAINT "crypto_holdings_note_encrypted";--> statement-breakpoint
ALTER TABLE "crypto_holdings" ADD CONSTRAINT "crypto_holdings_note_encrypted" CHECK ("note" IS NULL OR "note" LIKE 'enc:v1:%' OR "note" LIKE 'ut:v1:%') NOT VALID;--> statement-breakpoint
ALTER TABLE "balance_snapshots" DROP CONSTRAINT "balance_snapshots_note_encrypted";--> statement-breakpoint
ALTER TABLE "balance_snapshots" ADD CONSTRAINT "balance_snapshots_note_encrypted" CHECK ("note" IS NULL OR "note" LIKE 'enc:v1:%' OR "note" LIKE 'ut:v1:%') NOT VALID;--> statement-breakpoint
ALTER TABLE "envelope_movements" DROP CONSTRAINT "envelope_movements_note_encrypted";--> statement-breakpoint
ALTER TABLE "envelope_movements" ADD CONSTRAINT "envelope_movements_note_encrypted" CHECK ("note" IS NULL OR "note" LIKE 'enc:v1:%' OR "note" LIKE 'ut:v1:%') NOT VALID;--> statement-breakpoint
ALTER TABLE "budgets" DROP CONSTRAINT "budgets_note_encrypted";--> statement-breakpoint
ALTER TABLE "budgets" ADD CONSTRAINT "budgets_note_encrypted" CHECK ("note" IS NULL OR "note" LIKE 'enc:v1:%' OR "note" LIKE 'ut:v1:%') NOT VALID;--> statement-breakpoint
ALTER TABLE "month_closes" DROP CONSTRAINT "month_closes_notes_encrypted";--> statement-breakpoint
ALTER TABLE "month_closes" ADD CONSTRAINT "month_closes_notes_encrypted" CHECK ("notes" IS NULL OR "notes" LIKE 'enc:v1:%' OR "notes" LIKE 'ut:v1:%') NOT VALID;--> statement-breakpoint
ALTER TABLE "recurring_items" DROP CONSTRAINT "recurring_items_notes_encrypted";--> statement-breakpoint
ALTER TABLE "recurring_items" ADD CONSTRAINT "recurring_items_notes_encrypted" CHECK ("notes" IS NULL OR "notes" LIKE 'enc:v1:%' OR "notes" LIKE 'ut:v1:%') NOT VALID;--> statement-breakpoint
-- Once a user's text has moved (`user_keys.text_encrypted_at`), every one of
-- these columns holds `ut:v1:` only: clear text and the server's key are
-- refused, whoever writes. Each trigger names its columns.
CREATE FUNCTION refuse_clear_user_text() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  col text;
  value text;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM user_keys k
     WHERE k.user_id = NEW.user_id AND k.text_encrypted_at IS NOT NULL
  ) THEN
    RETURN NEW;
  END IF;
  FOREACH col IN ARRAY TG_ARGV LOOP
    value := to_jsonb(NEW) ->> col;
    IF value IS NOT NULL AND left(value, 6) <> 'ut:v1:' THEN
      RAISE EXCEPTION '%.% must be under the user''s key', TG_TABLE_NAME, col
        USING ERRCODE = 'check_violation';
    END IF;
  END LOOP;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER "transactions_user_text" BEFORE INSERT OR UPDATE OF "raw_label", "merchant", "note" ON "transactions" FOR EACH ROW EXECUTE FUNCTION refuse_clear_user_text('raw_label', 'merchant', 'note');--> statement-breakpoint
CREATE TRIGGER "receivables_user_text" BEFORE INSERT OR UPDATE OF "note", "forgiven_note" ON "receivables" FOR EACH ROW EXECUTE FUNCTION refuse_clear_user_text('note', 'forgiven_note');--> statement-breakpoint
CREATE TRIGGER "receivable_payments_user_text" BEFORE INSERT OR UPDATE OF "note" ON "receivable_payments" FOR EACH ROW EXECUTE FUNCTION refuse_clear_user_text('note');--> statement-breakpoint
CREATE TRIGGER "crypto_holdings_user_text" BEFORE INSERT OR UPDATE OF "note" ON "crypto_holdings" FOR EACH ROW EXECUTE FUNCTION refuse_clear_user_text('note');--> statement-breakpoint
CREATE TRIGGER "crypto_wallet_keys_user_text" BEFORE INSERT OR UPDATE OF "public_key" ON "crypto_wallet_keys" FOR EACH ROW EXECUTE FUNCTION refuse_clear_user_text('public_key');--> statement-breakpoint
CREATE TRIGGER "balance_snapshots_user_text" BEFORE INSERT OR UPDATE OF "note" ON "balance_snapshots" FOR EACH ROW EXECUTE FUNCTION refuse_clear_user_text('note');--> statement-breakpoint
CREATE TRIGGER "envelopes_user_text" BEFORE INSERT OR UPDATE OF "name" ON "envelopes" FOR EACH ROW EXECUTE FUNCTION refuse_clear_user_text('name');--> statement-breakpoint
CREATE TRIGGER "envelope_movements_user_text" BEFORE INSERT OR UPDATE OF "note" ON "envelope_movements" FOR EACH ROW EXECUTE FUNCTION refuse_clear_user_text('note');--> statement-breakpoint
CREATE TRIGGER "budgets_user_text" BEFORE INSERT OR UPDATE OF "note" ON "budgets" FOR EACH ROW EXECUTE FUNCTION refuse_clear_user_text('note');--> statement-breakpoint
CREATE TRIGGER "month_closes_user_text" BEFORE INSERT OR UPDATE OF "notes" ON "month_closes" FOR EACH ROW EXECUTE FUNCTION refuse_clear_user_text('notes');--> statement-breakpoint
CREATE TRIGGER "recurring_items_user_text" BEFORE INSERT OR UPDATE OF "notes" ON "recurring_items" FOR EACH ROW EXECUTE FUNCTION refuse_clear_user_text('notes');--> statement-breakpoint
CREATE TRIGGER "contacts_user_text" BEFORE INSERT OR UPDATE OF "name", "match_labels" ON "contacts" FOR EACH ROW EXECUTE FUNCTION refuse_clear_user_text('name', 'match_labels');
