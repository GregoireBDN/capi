-- #821 (API pentest #573): what a user types changes their own figures only.
-- Manual and statement prices of securities, a crypto price typed by hand,
-- a security's name and an exchange ticker's price id become each user's
-- own rows; the shared reference tables (securities, crypto_prices,
-- crypto_price_history) are only read by a user's request.
--
-- Existing rows: a security price is copied to every user holding the
-- security, an alias to every user with an exchange account, a manual crypto
-- price to every user with a crypto account; a manual day price in the
-- shared history is removed (it fills the user's own days at read time now).
-- Each user's security names start as the shared name.

-- 1. Security prices: one row per user (#821).
ALTER TABLE "security_prices" DROP CONSTRAINT "security_prices_security_day_unique";--> statement-breakpoint
ALTER TABLE "security_prices" ADD COLUMN "user_id" uuid;--> statement-breakpoint
INSERT INTO "security_prices" ("created_at", "updated_at", "user_id", "security_id", "day", "price_eur", "source")
  SELECT p."created_at", p."updated_at", h."user_id", p."security_id", p."day", p."price_eur", p."source"
    FROM "security_prices" p
    JOIN (SELECT DISTINCT "security_id", "user_id" FROM "position_lines") h ON h."security_id" = p."security_id"
   WHERE p."user_id" IS NULL;--> statement-breakpoint
DELETE FROM "security_prices" WHERE "user_id" IS NULL;--> statement-breakpoint
ALTER TABLE "security_prices" ALTER COLUMN "user_id" SET DEFAULT app_user_id();--> statement-breakpoint
ALTER TABLE "security_prices" ALTER COLUMN "user_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "security_prices" ADD CONSTRAINT "security_prices_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "security_prices" ADD CONSTRAINT "security_prices_user_security_day_unique" UNIQUE("user_id","security_id","day");--> statement-breakpoint
ALTER TABLE "security_prices" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "security_prices" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "security_prices_owner" ON "security_prices" USING ("user_id" = (SELECT app_user_id())) WITH CHECK ("user_id" = (SELECT app_user_id()));--> statement-breakpoint
CREATE TRIGGER "security_prices_not_for_admins" AFTER INSERT ON "security_prices" REFERENCING NEW TABLE AS added
  FOR EACH STATEMENT EXECUTE FUNCTION private_rows_not_for_admins();--> statement-breakpoint

-- 2. Each user's name of a security (#821, #822).
CREATE TABLE "security_labels" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"user_id" uuid DEFAULT app_user_id() NOT NULL,
	"security_id" uuid NOT NULL,
	"name" varchar(200) NOT NULL,
	CONSTRAINT "security_labels_user_security_unique" UNIQUE("user_id","security_id"),
	CONSTRAINT "security_labels_name_not_blank" CHECK (btrim("security_labels"."name") <> '')
);
--> statement-breakpoint
ALTER TABLE "security_labels" ADD CONSTRAINT "security_labels_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "security_labels" ADD CONSTRAINT "security_labels_security_id_securities_id_fk" FOREIGN KEY ("security_id") REFERENCES "public"."securities"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "security_labels_security_id_index" ON "security_labels" USING btree ("security_id");--> statement-breakpoint
INSERT INTO "security_labels" ("user_id", "security_id", "name")
  SELECT DISTINCT held."user_id", held."security_id", s."name"
    FROM (
      SELECT "user_id", "security_id" FROM "position_lines"
      UNION
      SELECT "user_id", "security_id" FROM "dividends" WHERE "security_id" IS NOT NULL
    ) held
    JOIN "securities" s ON s."id" = held."security_id";--> statement-breakpoint
CREATE TRIGGER "security_labels_set_updated_at" BEFORE UPDATE ON "security_labels" FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
ALTER TABLE "security_labels" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "security_labels" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "security_labels_owner" ON "security_labels" USING ("user_id" = (SELECT app_user_id())) WITH CHECK ("user_id" = (SELECT app_user_id()));--> statement-breakpoint
CREATE TRIGGER "security_labels_not_for_admins" AFTER INSERT ON "security_labels" REFERENCING NEW TABLE AS added
  FOR EACH STATEMENT EXECUTE FUNCTION private_rows_not_for_admins();--> statement-breakpoint

-- 3. Securities: the API reads them and adds a new ISIN, never changes one
-- (#821): its name stays the first one given (`capi_app` has no UPDATE nor
-- DELETE on it, app-role.ts). Row-level security is enabled, not forced, so
-- the tables' owner (migrations, the demo) still writes.
ALTER TABLE "securities" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "securities_read" ON "securities" FOR SELECT USING (true);--> statement-breakpoint
CREATE POLICY "securities_add" ON "securities" FOR INSERT WITH CHECK (true);--> statement-breakpoint

-- 4. Crypto prices typed by hand: one row per user (#821).
CREATE TABLE "crypto_manual_prices" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"user_id" uuid DEFAULT app_user_id() NOT NULL,
	"asset_id" varchar(100) NOT NULL,
	"price_eur" numeric(38, 12) NOT NULL,
	"set_at" timestamp with time zone NOT NULL,
	CONSTRAINT "crypto_manual_prices_user_asset_unique" UNIQUE("user_id","asset_id"),
	CONSTRAINT "crypto_manual_prices_price_non_negative" CHECK ("crypto_manual_prices"."price_eur" >= 0)
);
--> statement-breakpoint
ALTER TABLE "crypto_manual_prices" ADD CONSTRAINT "crypto_manual_prices_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
INSERT INTO "crypto_manual_prices" ("user_id", "asset_id", "price_eur", "set_at")
  SELECT owners."user_id", p."asset_id", p."price_eur", p."fetched_at"
    FROM "crypto_prices" p
    CROSS JOIN (SELECT DISTINCT "user_id" FROM "accounts" WHERE "type" = 'crypto') owners
   WHERE p."source" = 'manual';--> statement-breakpoint
DELETE FROM "crypto_prices" WHERE "source" = 'manual';--> statement-breakpoint
CREATE TRIGGER "crypto_manual_prices_set_updated_at" BEFORE UPDATE ON "crypto_manual_prices" FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
ALTER TABLE "crypto_manual_prices" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "crypto_manual_prices" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "crypto_manual_prices_owner" ON "crypto_manual_prices" USING ("user_id" = (SELECT app_user_id())) WITH CHECK ("user_id" = (SELECT app_user_id()));--> statement-breakpoint
CREATE TRIGGER "crypto_manual_prices_not_for_admins" AFTER INSERT ON "crypto_manual_prices" REFERENCING NEW TABLE AS added
  FOR EACH STATEMENT EXECUTE FUNCTION private_rows_not_for_admins();--> statement-breakpoint

-- 5. The price feed's tables hold its prices only, and are written by the
-- feed (no user named), never by a user's request (#821).
DELETE FROM "crypto_price_history" WHERE "source" <> 'provider';--> statement-breakpoint
ALTER TABLE "crypto_prices" ADD CONSTRAINT "crypto_prices_feed_only" CHECK ("crypto_prices"."source" = 'provider');--> statement-breakpoint
ALTER TABLE "crypto_price_history" ADD CONSTRAINT "crypto_price_history_feed_only" CHECK ("crypto_price_history"."source" = 'provider');--> statement-breakpoint
ALTER TABLE "crypto_prices" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "crypto_prices_read" ON "crypto_prices" FOR SELECT USING (true);--> statement-breakpoint
CREATE POLICY "crypto_prices_feed" ON "crypto_prices" USING ((SELECT app_user_id()) IS NULL) WITH CHECK ((SELECT app_user_id()) IS NULL);--> statement-breakpoint
ALTER TABLE "crypto_price_history" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "crypto_price_history_read" ON "crypto_price_history" FOR SELECT USING (true);--> statement-breakpoint
CREATE POLICY "crypto_price_history_feed" ON "crypto_price_history" USING ((SELECT app_user_id()) IS NULL) WITH CHECK ((SELECT app_user_id()) IS NULL);--> statement-breakpoint

-- 6. An exchange ticker's price id: one row per user (#821).
ALTER TABLE "crypto_asset_aliases" DROP CONSTRAINT "crypto_asset_aliases_ticker_unique";--> statement-breakpoint
ALTER TABLE "crypto_asset_aliases" ADD COLUMN "user_id" uuid;--> statement-breakpoint
INSERT INTO "crypto_asset_aliases" ("created_at", "updated_at", "user_id", "ticker", "asset_id", "symbol", "name")
  SELECT a."created_at", a."updated_at", owners."user_id", a."ticker", a."asset_id", a."symbol", a."name"
    FROM "crypto_asset_aliases" a
    CROSS JOIN (SELECT DISTINCT "user_id" FROM "accounts" WHERE "type" = 'crypto' AND "crypto_source" = 'exchange') owners
   WHERE a."user_id" IS NULL;--> statement-breakpoint
DELETE FROM "crypto_asset_aliases" WHERE "user_id" IS NULL;--> statement-breakpoint
ALTER TABLE "crypto_asset_aliases" ALTER COLUMN "user_id" SET DEFAULT app_user_id();--> statement-breakpoint
ALTER TABLE "crypto_asset_aliases" ALTER COLUMN "user_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "crypto_asset_aliases" ADD CONSTRAINT "crypto_asset_aliases_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crypto_asset_aliases" ADD CONSTRAINT "crypto_asset_aliases_user_ticker_unique" UNIQUE("user_id","ticker");--> statement-breakpoint
ALTER TABLE "crypto_asset_aliases" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "crypto_asset_aliases" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "crypto_asset_aliases_owner" ON "crypto_asset_aliases" USING ("user_id" = (SELECT app_user_id())) WITH CHECK ("user_id" = (SELECT app_user_id()));--> statement-breakpoint
CREATE TRIGGER "crypto_asset_aliases_not_for_admins" AFTER INSERT ON "crypto_asset_aliases" REFERENCING NEW TABLE AS added
  FOR EACH STATEMENT EXECUTE FUNCTION private_rows_not_for_admins();
