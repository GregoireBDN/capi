-- #1312 bank connections (ADR 0014): a consent to read bank accounts through
-- a provider, and the Capi account each bank account feeds. Two new private
-- tables: no existing rows.
CREATE TYPE "public"."bank_connection_state" AS ENUM('pending', 'active', 'ended');--> statement-breakpoint
CREATE TYPE "public"."connected_account_kind" AS ENUM('checking', 'savings', 'card', 'other');--> statement-breakpoint
CREATE TABLE "bank_connection_accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"user_id" uuid DEFAULT app_user_id() NOT NULL,
	"connection_id" uuid NOT NULL,
	"account_ref" text NOT NULL,
	"stable_ref" text,
	"kind" "connected_account_kind" NOT NULL,
	"currency" char(3) NOT NULL,
	"account_id" uuid,
	"last_read_on" date,
	CONSTRAINT "bank_connection_accounts_one_feed" UNIQUE("user_id","account_id"),
	CONSTRAINT "bank_connection_accounts_account_ref_encrypted" CHECK ("bank_connection_accounts"."account_ref" LIKE 'enc:v1:%'),
	CONSTRAINT "bank_connection_accounts_stable_ref_encrypted" CHECK ("bank_connection_accounts"."stable_ref" IS NULL OR "bank_connection_accounts"."stable_ref" LIKE 'enc:v1:%'),
	CONSTRAINT "bank_connection_accounts_feed_eur" CHECK ("bank_connection_accounts"."account_id" IS NULL OR "bank_connection_accounts"."currency" = 'EUR'),
	CONSTRAINT "bank_connection_accounts_last_read_of_feed" CHECK ("bank_connection_accounts"."last_read_on" IS NULL OR "bank_connection_accounts"."account_id" IS NOT NULL)
);
--> statement-breakpoint
CREATE TABLE "bank_connections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"user_id" uuid DEFAULT app_user_id() NOT NULL,
	"provider" varchar(32) NOT NULL,
	"bank_name" varchar(200) NOT NULL,
	"bank_country" char(2) NOT NULL,
	"state" "bank_connection_state" DEFAULT 'pending' NOT NULL,
	"consent_ref" text,
	"valid_until" timestamp with time zone,
	"request_hash" char(64),
	"request_expires_at" timestamp with time zone,
	CONSTRAINT "bank_connections_request_unique" UNIQUE("user_id","request_hash"),
	CONSTRAINT "bank_connections_provider_id" CHECK ("bank_connections"."provider" ~ '^[a-z][a-z0-9_]*$'),
	CONSTRAINT "bank_connections_country" CHECK ("bank_connections"."bank_country" ~ '^[A-Z]{2}$'),
	CONSTRAINT "bank_connections_consent_iff_given" CHECK (("bank_connections"."state"::text = 'pending') = ("bank_connections"."consent_ref" IS NULL) AND ("bank_connections"."consent_ref" IS NULL) = ("bank_connections"."valid_until" IS NULL)),
	CONSTRAINT "bank_connections_consent_ref_encrypted" CHECK ("bank_connections"."consent_ref" IS NULL OR "bank_connections"."consent_ref" LIKE 'enc:v1:%'),
	CONSTRAINT "bank_connections_request" CHECK (("bank_connections"."request_hash" IS NULL) = ("bank_connections"."request_expires_at" IS NULL) AND ("bank_connections"."request_hash" IS NULL OR "bank_connections"."request_hash" ~ '^[0-9a-f]{64}$') AND ("bank_connections"."state"::text <> 'pending' OR "bank_connections"."request_hash" IS NOT NULL))
);
--> statement-breakpoint
ALTER TABLE "bank_connection_accounts" ADD CONSTRAINT "bank_connection_accounts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bank_connection_accounts" ADD CONSTRAINT "bank_connection_accounts_connection_id_bank_connections_id_fk" FOREIGN KEY ("connection_id") REFERENCES "public"."bank_connections"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bank_connection_accounts" ADD CONSTRAINT "bank_connection_accounts_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bank_connections" ADD CONSTRAINT "bank_connections_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "bank_connection_accounts_connection_id_index" ON "bank_connection_accounts" USING btree ("connection_id");--> statement-breakpoint
-- Composite keys (ADR 0009): a bank account belongs to a connection of its
-- owner and feeds an account of its owner.
ALTER TABLE "bank_connections" ADD CONSTRAINT "bank_connections_id_owner_unique" UNIQUE ("id", "user_id");--> statement-breakpoint
ALTER TABLE "bank_connection_accounts" ADD CONSTRAINT "bank_connection_accounts_connection_id_owner_fk" FOREIGN KEY ("connection_id", "user_id") REFERENCES "bank_connections" ("id", "user_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "bank_connection_accounts" ADD CONSTRAINT "bank_connection_accounts_account_id_owner_fk" FOREIGN KEY ("account_id", "user_id") REFERENCES "accounts" ("id", "user_id") ON DELETE SET NULL ("account_id");--> statement-breakpoint
-- Only an account that takes imports is fed: checking or savings, not
-- « Solde seul ». A feed that stops (its account deleted, or chosen no
-- more) forgets the last day it read.
CREATE FUNCTION bank_connection_accounts_feed() RETURNS trigger
  LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.account_id IS NULL THEN
    NEW.last_read_on := NULL;
  ELSIF NOT EXISTS (
    SELECT 1 FROM accounts
     WHERE id = NEW.account_id AND type::text IN ('checking', 'savings') AND NOT balance_only
  ) THEN
    RAISE EXCEPTION 'a bank connection feeds an account that takes imports'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'bank_connection_accounts_feed_imported', TABLE = 'bank_connection_accounts';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER "bank_connection_accounts_feed" BEFORE INSERT OR UPDATE OF "account_id", "last_read_on" ON "bank_connection_accounts"
  FOR EACH ROW EXECUTE FUNCTION bank_connection_accounts_feed();--> statement-breakpoint
-- An account that turns « Solde seul » is fed no more.
CREATE FUNCTION accounts_balance_only_unfed() RETURNS trigger
  LANGUAGE plpgsql AS $$
BEGIN
  UPDATE bank_connection_accounts SET account_id = NULL WHERE account_id = NEW.id;
  RETURN NULL;
END;
$$;--> statement-breakpoint
CREATE TRIGGER "accounts_balance_only_unfed" AFTER UPDATE OF "balance_only" ON "accounts"
  FOR EACH ROW WHEN (NEW.balance_only AND NOT OLD.balance_only) EXECUTE FUNCTION accounts_balance_only_unfed();--> statement-breakpoint
CREATE TRIGGER "bank_connections_set_updated_at" BEFORE UPDATE ON "bank_connections" FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
-- Private rows (ADR 0009): each user reads and writes only their own.
ALTER TABLE "bank_connections" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "bank_connections" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "bank_connections_owner" ON "bank_connections" USING ("user_id" = (SELECT app_user_id())) WITH CHECK ("user_id" = (SELECT app_user_id()));--> statement-breakpoint
CREATE TRIGGER "bank_connections_not_for_admins" AFTER INSERT ON "bank_connections" REFERENCING NEW TABLE AS added
  FOR EACH STATEMENT EXECUTE FUNCTION private_rows_not_for_admins();--> statement-breakpoint
CREATE TRIGGER "bank_connection_accounts_set_updated_at" BEFORE UPDATE ON "bank_connection_accounts" FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
-- Private rows (ADR 0009): each user reads and writes only their own.
ALTER TABLE "bank_connection_accounts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "bank_connection_accounts" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "bank_connection_accounts_owner" ON "bank_connection_accounts" USING ("user_id" = (SELECT app_user_id())) WITH CHECK ("user_id" = (SELECT app_user_id()));--> statement-breakpoint
CREATE TRIGGER "bank_connection_accounts_not_for_admins" AFTER INSERT ON "bank_connection_accounts" REFERENCING NEW TABLE AS added
  FOR EACH STATEMENT EXECUTE FUNCTION private_rows_not_for_admins();
