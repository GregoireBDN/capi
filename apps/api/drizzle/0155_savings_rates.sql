-- #2001 the yearly rate of a savings account, typed by hand, from a day on.
-- A new private table (ADR 0009). No existing row changes: no account has a
-- rate until its owner types one.
--> statement-breakpoint
CREATE TABLE "savings_rates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"user_id" uuid DEFAULT app_user_id() NOT NULL,
	"account_id" uuid NOT NULL,
	"effective_from" date NOT NULL,
	"bps" smallint NOT NULL,
	CONSTRAINT "savings_rates_account_day_unique" UNIQUE("user_id","account_id","effective_from"),
	CONSTRAINT "savings_rates_bps_range" CHECK ("savings_rates"."bps" between 0 and 2000)
);
--> statement-breakpoint
ALTER TABLE "savings_rates" ADD CONSTRAINT "savings_rates_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "savings_rates" ADD CONSTRAINT "savings_rates_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
-- Composite key (ADR 0009): a rate names an account of its own owner.
ALTER TABLE "savings_rates" ADD CONSTRAINT "savings_rates_account_id_owner_fk" FOREIGN KEY ("account_id", "user_id") REFERENCES "accounts" ("id", "user_id") ON DELETE CASCADE;--> statement-breakpoint
CREATE TRIGGER "savings_rates_set_updated_at" BEFORE UPDATE ON "savings_rates" FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
-- Private rows (ADR 0009): each user reads and writes only their own.
ALTER TABLE "savings_rates" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "savings_rates" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "savings_rates_owner" ON "savings_rates" USING ("user_id" = (SELECT app_user_id())) WITH CHECK ("user_id" = (SELECT app_user_id()));--> statement-breakpoint
CREATE TRIGGER "savings_rates_not_for_admins" AFTER INSERT ON "savings_rates" REFERENCING NEW TABLE AS added
  FOR EACH STATEMENT EXECUTE FUNCTION private_rows_not_for_admins();--> statement-breakpoint
-- Only a savings account has a rate (an account never changes type).
CREATE FUNCTION savings_rates_only_savings() RETURNS trigger
  LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM accounts WHERE id = NEW.account_id AND type::text = 'savings'
  ) THEN
    RAISE EXCEPTION 'only a savings account has a rate'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'savings_rates_only_savings', TABLE = 'savings_rates';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER "savings_rates_only_savings" BEFORE INSERT OR UPDATE OF "account_id" ON "savings_rates"
  FOR EACH ROW EXECUTE FUNCTION savings_rates_only_savings();
