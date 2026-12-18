ALTER TYPE "public"."snapshot_source" ADD VALUE 'estimated';--> statement-breakpoint
-- An estimated value (#939) is a month end with no statement, after the
-- account's latest real value: only on a PEA, a compte-titres, a life
-- insurance or employee savings, on the last day of a month, with no
-- invested amount (never a typed figure), and never on or before a real
-- value of the same account. `::text`: the new enum value can't be used as
-- one before this migration commits.
CREATE OR REPLACE FUNCTION balance_snapshots_source_by_type() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  account_type text;
BEGIN
  SELECT a.type::text INTO account_type FROM accounts a WHERE a.id = NEW.account_id;
  IF account_type = 'crypto' THEN
    IF NEW.source::text <> 'computed' THEN
      RAISE EXCEPTION 'A crypto account''s values are computed, every other account''s typed'
        USING ERRCODE = 'check_violation', CONSTRAINT = 'balance_snapshots_source_by_type', TABLE = 'balance_snapshots';
    END IF;
  ELSIF NEW.source::text = 'computed' AND NOT EXISTS (
    SELECT 1 FROM position_statements p WHERE p.account_id = NEW.account_id AND p.as_of <= NEW.date
  ) THEN
    RAISE EXCEPTION 'Only a crypto account or an account valued by its lines has computed values'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'balance_snapshots_source_by_type', TABLE = 'balance_snapshots';
  ELSIF NEW.source::text = 'estimated' THEN
    IF account_type NOT IN ('brokerage', 'securities', 'life_insurance', 'employee_savings') THEN
      RAISE EXCEPTION 'Only a PEA, a compte-titres, a life insurance or employee savings has estimated values'
        USING ERRCODE = 'check_violation', CONSTRAINT = 'balance_snapshots_estimate_rules', TABLE = 'balance_snapshots';
    END IF;
    IF NEW.date <> (date_trunc('month', NEW.date) + interval '1 month - 1 day')::date THEN
      RAISE EXCEPTION 'An estimated value is a month end'
        USING ERRCODE = 'check_violation', CONSTRAINT = 'balance_snapshots_estimate_rules', TABLE = 'balance_snapshots';
    END IF;
    IF NEW.contributions_cents IS NOT NULL THEN
      RAISE EXCEPTION 'An estimated value has no invested amount'
        USING ERRCODE = 'check_violation', CONSTRAINT = 'balance_snapshots_estimate_rules', TABLE = 'balance_snapshots';
    END IF;
    IF EXISTS (
      SELECT 1 FROM balance_snapshots b
      WHERE b.account_id = NEW.account_id AND b.date >= NEW.date
        AND b.source::text <> 'estimated' AND b.id <> NEW.id
    ) THEN
      RAISE EXCEPTION 'An estimated value comes after the account''s latest real value'
        USING ERRCODE = 'check_violation', CONSTRAINT = 'balance_snapshots_estimate_rules', TABLE = 'balance_snapshots';
    END IF;
  END IF;
  RETURN NEW;
END $$;--> statement-breakpoint
DROP TRIGGER "balance_snapshots_source_by_type" ON "balance_snapshots";--> statement-breakpoint
CREATE TRIGGER "balance_snapshots_source_by_type" BEFORE INSERT OR UPDATE OF "source", "account_id", "date", "contributions_cents" ON "balance_snapshots" FOR EACH ROW EXECUTE FUNCTION balance_snapshots_source_by_type();--> statement-breakpoint
-- A real value (a statement, a typed value, the lines' value) replaces the
-- account's estimates on its day and before it (#939), on every write path,
-- before the row is checked against the one of its day.
CREATE FUNCTION balance_snapshots_estimates_replaced() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.source::text <> 'estimated' THEN
    DELETE FROM balance_snapshots b
    WHERE b.account_id = NEW.account_id AND b.date <= NEW.date
      AND b.source::text = 'estimated' AND b.id <> NEW.id;
  END IF;
  RETURN NEW;
END $$;--> statement-breakpoint
CREATE TRIGGER "balance_snapshots_estimates_replaced" BEFORE INSERT OR UPDATE OF "source", "account_id", "date" ON "balance_snapshots" FOR EACH ROW EXECUTE FUNCTION balance_snapshots_estimates_replaced();
