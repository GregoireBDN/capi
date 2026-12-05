ALTER TABLE "accounts" ADD COLUMN "balance_only" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_balance_only_bank" CHECK (NOT "accounts"."balance_only" OR "accounts"."type"::text IN ('checking', 'savings'));--> statement-breakpoint
-- A « Solde seul » account takes no import (#775): its balance is the one
-- typed by hand, never a statement's.
CREATE FUNCTION imports_not_balance_only() RETURNS trigger
  LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM accounts WHERE id = NEW.account_id AND balance_only
  ) THEN
    RAISE EXCEPTION 'a « Solde seul » account takes no import'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'imports_not_balance_only', TABLE = 'imports';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER "imports_not_balance_only" BEFORE INSERT OR UPDATE OF "account_id" ON "imports"
  FOR EACH ROW EXECUTE FUNCTION imports_not_balance_only();--> statement-breakpoint
-- An account already fed by imports stays so: it can't become « Solde seul »
-- while it holds an import or a bank row (#775).
CREATE FUNCTION accounts_balance_only_without_imports() RETURNS trigger
  LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.balance_only AND NOT OLD.balance_only AND (
    EXISTS (SELECT 1 FROM imports WHERE account_id = NEW.id)
    OR EXISTS (SELECT 1 FROM transactions WHERE account_id = NEW.id AND NOT manual)
  ) THEN
    RAISE EXCEPTION 'an account fed by imports can''t become « Solde seul »'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'accounts_balance_only_without_imports', TABLE = 'accounts';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER "accounts_balance_only_without_imports" BEFORE UPDATE OF "balance_only" ON "accounts"
  FOR EACH ROW EXECUTE FUNCTION accounts_balance_only_without_imports();
