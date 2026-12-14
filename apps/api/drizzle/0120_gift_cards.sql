ALTER TYPE "public"."account_type" ADD VALUE 'gift_card';--> statement-breakpoint
ALTER TABLE "accounts" ADD COLUMN "expires_on" date;--> statement-breakpoint
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_expires_on_gift_card" CHECK ("accounts"."expires_on" IS NULL OR "accounts"."type"::text = 'gift_card');--> statement-breakpoint
-- A gift card's credit is exceptional income (#941): marked one-off, so the
-- savings rate and the month comparisons stay fair. Named to run after
-- `transactions_kind_follows_category`, which sets the kind.
CREATE FUNCTION transactions_one_off_gift_card_credit() RETURNS trigger
  LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.kind = 'income' AND NEW.account_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM accounts WHERE id = NEW.account_id AND type::text = 'gift_card'
  ) THEN
    NEW.is_one_off := true;
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER "transactions_one_off_gift_card_credit" BEFORE INSERT OR UPDATE ON "transactions"
  FOR EACH ROW EXECUTE FUNCTION transactions_one_off_gift_card_credit();--> statement-breakpoint
-- A gift card is never spent beyond what is on it, and closes (archived)
-- once nothing is left (#941). Its balance is the sum of its transactions.
CREATE FUNCTION transactions_gift_card_balance() RETURNS trigger
  LANGUAGE plpgsql AS $$
DECLARE
  card uuid;
  left_cents bigint;
BEGIN
  FOR card IN
    SELECT DISTINCT id FROM unnest(ARRAY[
      CASE WHEN TG_OP <> 'INSERT' THEN OLD.account_id END,
      CASE WHEN TG_OP <> 'DELETE' THEN NEW.account_id END
    ]) AS id WHERE id IS NOT NULL
  LOOP
    CONTINUE WHEN NOT EXISTS (
      SELECT 1 FROM accounts WHERE id = card AND type::text = 'gift_card'
    );
    SELECT sum(amount_cents) INTO left_cents FROM transactions WHERE account_id = card;
    IF left_cents < 0 THEN
      RAISE EXCEPTION 'a gift card is never spent beyond what is on it'
        USING ERRCODE = 'check_violation', CONSTRAINT = 'transactions_gift_card_balance', TABLE = 'transactions';
    END IF;
    IF left_cents = 0 THEN
      UPDATE accounts SET archived_at = now() WHERE id = card AND archived_at IS NULL;
    END IF;
  END LOOP;
  RETURN NULL;
END;
$$;--> statement-breakpoint
CREATE TRIGGER "transactions_gift_card_balance" AFTER INSERT OR UPDATE OR DELETE ON "transactions"
  FOR EACH ROW EXECUTE FUNCTION transactions_gift_card_balance();--> statement-breakpoint
-- A gift card's balance comes from its transactions only (#941): no typed
-- balance on it.
CREATE FUNCTION balance_snapshots_not_gift_card() RETURNS trigger
  LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM accounts WHERE id = NEW.account_id AND type::text = 'gift_card'
  ) THEN
    RAISE EXCEPTION 'a gift card''s balance comes from its transactions'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'balance_snapshots_not_gift_card', TABLE = 'balance_snapshots';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER "balance_snapshots_not_gift_card" BEFORE INSERT OR UPDATE OF "account_id" ON "balance_snapshots"
  FOR EACH ROW EXECUTE FUNCTION balance_snapshots_not_gift_card();
