-- #1658 the dividends proposed in « À faire »: what each security held pays per
-- share (`announced_dividends`), « Pas reçu » (`dividend_refusals`), and the
-- proposal a dividend confirms (`dividends.announced_id`). Two new private
-- tables (ADR 0009). No existing row changes.
CREATE TABLE "announced_dividends" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"user_id" uuid DEFAULT app_user_id() NOT NULL,
	"security_id" uuid NOT NULL,
	"ex_day" date NOT NULL,
	"paid_on" date NOT NULL,
	"amount_per_share" numeric(38, 12) NOT NULL,
	"currency" char(3) NOT NULL,
	CONSTRAINT "announced_dividends_user_security_day_unique" UNIQUE("user_id","security_id","ex_day"),
	CONSTRAINT "announced_dividends_id_user_id_unique" UNIQUE("id","user_id"),
	CONSTRAINT "announced_dividends_amount_positive" CHECK ("announced_dividends"."amount_per_share" > 0),
	CONSTRAINT "announced_dividends_days" CHECK ("announced_dividends"."paid_on" >= "announced_dividends"."ex_day"),
	CONSTRAINT "announced_dividends_currency" CHECK ("announced_dividends"."currency" ~ '^[A-Z]{3}$')
);
--> statement-breakpoint
CREATE TABLE "dividend_refusals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"user_id" uuid DEFAULT app_user_id() NOT NULL,
	"account_id" uuid NOT NULL,
	"announced_id" uuid NOT NULL,
	CONSTRAINT "dividend_refusals_once" UNIQUE("user_id","account_id","announced_id")
);
--> statement-breakpoint
ALTER TABLE "dividends" ADD COLUMN "announced_id" uuid;--> statement-breakpoint
ALTER TABLE "announced_dividends" ADD CONSTRAINT "announced_dividends_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "announced_dividends" ADD CONSTRAINT "announced_dividends_security_id_securities_id_fk" FOREIGN KEY ("security_id") REFERENCES "public"."securities"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dividend_refusals" ADD CONSTRAINT "dividend_refusals_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dividend_refusals" ADD CONSTRAINT "dividend_refusals_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dividend_refusals" ADD CONSTRAINT "dividend_refusals_announced_id_announced_dividends_id_fk" FOREIGN KEY ("announced_id") REFERENCES "public"."announced_dividends"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "announced_dividends_security_id_index" ON "announced_dividends" USING btree ("security_id");--> statement-breakpoint
CREATE INDEX "dividend_refusals_announced_id_index" ON "dividend_refusals" USING btree ("announced_id");--> statement-breakpoint
ALTER TABLE "dividends" ADD CONSTRAINT "dividends_announced_id_announced_dividends_id_fk" FOREIGN KEY ("announced_id") REFERENCES "public"."announced_dividends"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "dividends_announced_id_index" ON "dividends" USING btree ("announced_id");--> statement-breakpoint
ALTER TABLE "dividends" ADD CONSTRAINT "dividends_announced_once" UNIQUE("user_id","account_id","announced_id");--> statement-breakpoint
-- Composite keys (ADR 0009): a refusal and a confirmed dividend name an
-- account and a proposal of their own owner.
ALTER TABLE "dividend_refusals" ADD CONSTRAINT "dividend_refusals_account_id_owner_fk" FOREIGN KEY ("account_id", "user_id") REFERENCES "accounts" ("id", "user_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "dividend_refusals" ADD CONSTRAINT "dividend_refusals_announced_id_owner_fk" FOREIGN KEY ("announced_id", "user_id") REFERENCES "announced_dividends" ("id", "user_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "dividends" ADD CONSTRAINT "dividends_announced_id_owner_fk" FOREIGN KEY ("announced_id", "user_id") REFERENCES "announced_dividends" ("id", "user_id") ON DELETE SET NULL ("announced_id");--> statement-breakpoint
CREATE TRIGGER "announced_dividends_set_updated_at" BEFORE UPDATE ON "announced_dividends" FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
-- Private rows (ADR 0009): each user reads and writes only their own.
ALTER TABLE "announced_dividends" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "announced_dividends" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "announced_dividends_owner" ON "announced_dividends" USING ("user_id" = (SELECT app_user_id())) WITH CHECK ("user_id" = (SELECT app_user_id()));--> statement-breakpoint
CREATE TRIGGER "announced_dividends_not_for_admins" AFTER INSERT ON "announced_dividends" REFERENCING NEW TABLE AS added
  FOR EACH STATEMENT EXECUTE FUNCTION private_rows_not_for_admins();--> statement-breakpoint
CREATE TRIGGER "dividend_refusals_set_updated_at" BEFORE UPDATE ON "dividend_refusals" FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
-- Private rows (ADR 0009): each user reads and writes only their own.
ALTER TABLE "dividend_refusals" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "dividend_refusals" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "dividend_refusals_owner" ON "dividend_refusals" USING ("user_id" = (SELECT app_user_id())) WITH CHECK ("user_id" = (SELECT app_user_id()));--> statement-breakpoint
CREATE TRIGGER "dividend_refusals_not_for_admins" AFTER INSERT ON "dividend_refusals" REFERENCING NEW TABLE AS added
  FOR EACH STATEMENT EXECUTE FUNCTION private_rows_not_for_admins();--> statement-breakpoint
-- A PEA receives dividends too (#1658; a compte-titres only since 0048): the
-- accounts that hold titles, for a dividend and for its « Pas reçu ».
CREATE OR REPLACE FUNCTION "dividends_account_type"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  takes boolean;
BEGIN
  SELECT a.type::text IN ('brokerage', 'securities') INTO takes FROM accounts a WHERE a.id = NEW.account_id;
  IF takes IS NOT TRUE THEN
    RAISE EXCEPTION 'Only a PEA or a compte-titres records dividends'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'dividends_account_type', TABLE = TG_TABLE_NAME;
  END IF;
  RETURN NEW;
END $$;--> statement-breakpoint
CREATE TRIGGER "dividend_refusals_account_type" BEFORE INSERT OR UPDATE OF "account_id" ON "dividend_refusals" FOR EACH ROW EXECUTE FUNCTION dividends_account_type();
