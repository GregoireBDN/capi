-- #747 (ADR 0011 B3): once a user's labels are under their key, the import
-- dedupe hashes of their bank rows are keyed too (`k:` + HMAC under a key
-- derived from the data key), so a dump no longer lets anyone test a guess
-- of a label. The sweep that moves a user (`database/text-sweep.ts`) makes
-- their stored hashes again under the key, keeping each row's occurrence.
--
-- A keyed dedupe hash (#747): `k:` and 62 hex characters, nothing else.
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_keyed_hash_form" CHECK ("transactions"."dedupe_hash" not like 'k:%' or "transactions"."dedupe_hash" ~ '^k:[0-9a-f]{62}$');--> statement-breakpoint
-- Once a user is moved (`user_keys.text_encrypted_at`), a bank row's hash is
-- keyed: an unkeyed one is refused, whoever writes. Rows noted by hand keep
-- their `manual:` hash.
CREATE FUNCTION refuse_unkeyed_dedupe_hash() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NOT NEW.manual AND left(NEW.dedupe_hash, 2) <> 'k:' AND EXISTS (
    SELECT 1 FROM user_keys k
     WHERE k.user_id = NEW.user_id AND k.text_encrypted_at IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'transactions.dedupe_hash must be keyed for a moved user'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER "transactions_keyed_dedupe_hash" BEFORE INSERT OR UPDATE OF "dedupe_hash", "manual" ON "transactions" FOR EACH ROW EXECUTE FUNCTION refuse_unkeyed_dedupe_hash();--> statement-breakpoint
-- Users already moved (staging, previews: production has none, its switch
-- is off) still hold unkeyed hashes: they are moved again by their next
-- request that holds the key, which finds their text moved and makes their
-- hashes again. Until then their text is accepted as before the move.
UPDATE "user_keys" SET "text_encrypted_at" = NULL WHERE "text_encrypted_at" IS NOT NULL;
