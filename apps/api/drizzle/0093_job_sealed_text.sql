-- #749 (ADR 0011 B5): jobs run without the user's data key. What a job
-- writes for a moved user (an expected charge's label and merchant) is
-- sealed to their public key (`us:v1:`, `common/encryption/sealed-text.ts`):
-- the job cannot read it, and the user's next request that holds the key
-- makes it `ut:v1:` again (`database/text-sweep.ts`, `resealUserText`).
--
-- When a job last sealed a text for the user, to the millisecond (the API
-- clears it only if it has not changed since it read it).
ALTER TABLE "user_keys" ADD COLUMN "sealed_text_at" timestamp with time zone;--> statement-breakpoint
-- The owner's choice per wallet key, « adresse au niveau 1 »: a copy of the
-- key under the server's key (#569) that the nightly sync reads while they
-- are away. Null: synced only while they are signed in.
ALTER TABLE "crypto_wallet_keys" ADD COLUMN "sync_key" text;--> statement-breakpoint
-- That copy is never in clear.
ALTER TABLE "crypto_wallet_keys" ADD CONSTRAINT "crypto_wallet_keys_sync_key_encrypted" CHECK ("sync_key" IS NULL OR "sync_key" LIKE 'enc:v1:%');--> statement-breakpoint
-- A sealed merchant is longer than 255 characters too.
ALTER TABLE "transactions" DROP CONSTRAINT "transactions_merchant_length";--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_merchant_length" CHECK ("merchant" IS NULL OR "merchant" LIKE 'ut:v1:%' OR "merchant" LIKE 'us:v1:%' OR char_length("merchant") <= 255);--> statement-breakpoint
-- Once a user is moved, these columns hold `ut:v1:` only, but for a
-- transaction's bank label and merchant (the columns a job writes), which
-- may hold `us:v1:` sealed by a job; a sealed value marks the user so their
-- next request opens it.
CREATE OR REPLACE FUNCTION refuse_clear_user_text() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  col text;
  value text;
  sealed boolean := false;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM user_keys k
     WHERE k.user_id = NEW.user_id AND k.text_encrypted_at IS NOT NULL
  ) THEN
    RETURN NEW;
  END IF;
  FOREACH col IN ARRAY TG_ARGV LOOP
    value := to_jsonb(NEW) ->> col;
    IF value IS NULL OR left(value, 6) = 'ut:v1:' THEN
      CONTINUE;
    ELSIF left(value, 6) = 'us:v1:' AND TG_TABLE_NAME = 'transactions'
      AND col IN ('raw_label', 'merchant') THEN
      sealed := true;
    ELSE
      RAISE EXCEPTION '%.% must be under the user''s key', TG_TABLE_NAME, col
        USING ERRCODE = 'check_violation';
    END IF;
  END LOOP;
  IF sealed THEN
    UPDATE user_keys SET sealed_text_at = date_trunc('milliseconds', now())
     WHERE user_id = NEW.user_id;
  END IF;
  RETURN NEW;
END;
$$;
