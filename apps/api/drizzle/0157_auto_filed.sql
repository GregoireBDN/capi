-- #1567 a transaction filed by Capi's own list of known names, not by hand:
-- a rule may still take it over. Every existing row starts at false: none
-- changes, what was filed by hand stays so.
ALTER TABLE "transactions" ADD COLUMN "auto_filed" boolean DEFAULT false NOT NULL;--> statement-breakpoint
-- A category deleted (its key set to null) or a rule set: no longer filed by
-- Capi's list, in the same statement.
CREATE FUNCTION transactions_clear_auto_filed() RETURNS trigger
  LANGUAGE plpgsql AS $$
BEGIN
  NEW.auto_filed := false;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER "transactions_clear_auto_filed" BEFORE UPDATE ON "transactions"
  FOR EACH ROW
  WHEN (OLD.auto_filed AND NEW.auto_filed AND (NEW.category_id IS NULL OR NEW.rule_id IS NOT NULL))
  EXECUTE FUNCTION transactions_clear_auto_filed();--> statement-breakpoint
-- Filed by Capi's list: a category, and no rule.
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_auto_filed_without_rule" CHECK (not "transactions"."auto_filed" or ("transactions"."category_id" is not null and "transactions"."rule_id" is null));