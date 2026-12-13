-- #963: fuel shared with a contact (the « Essence » module, epic #962):
-- fuel shares, their categories, cars, the car picked for a fill, trips in
-- the other's car and the month ends written. New tables, a new receivable
-- origin and the module in the registry: no existing row changes.
--> statement-breakpoint
CREATE TYPE "public"."fuel_driver" AS ENUM('me', 'contact');--> statement-breakpoint
CREATE TYPE "public"."fuel_share_mode" AS ENUM('half', 'percent', 'own_car');--> statement-breakpoint
ALTER TYPE "public"."receivable_origin" ADD VALUE 'fuel';--> statement-breakpoint
CREATE TABLE "cars" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"user_id" uuid DEFAULT app_user_id() NOT NULL,
	"share_id" uuid NOT NULL,
	"name" text NOT NULL,
	"driver" "fuel_driver" NOT NULL,
	"cost_per_km" integer,
	CONSTRAINT "cars_cost_per_km_range" CHECK ("cars"."cost_per_km" is null or ("cars"."cost_per_km" > 0 and "cars"."cost_per_km" <= 10000))
);
--> statement-breakpoint
CREATE TABLE "fuel_fill_cars" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"user_id" uuid DEFAULT app_user_id() NOT NULL,
	"transaction_id" uuid NOT NULL,
	"car_id" uuid NOT NULL,
	CONSTRAINT "fuel_fill_cars_transaction_unique" UNIQUE("user_id","transaction_id")
);
--> statement-breakpoint
CREATE TABLE "fuel_months" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"user_id" uuid DEFAULT app_user_id() NOT NULL,
	"share_id" uuid NOT NULL,
	"month" date NOT NULL,
	"mode" "fuel_share_mode" NOT NULL,
	"pot_cents" bigint NOT NULL,
	"contact_cents" bigint NOT NULL,
	CONSTRAINT "fuel_months_month_unique" UNIQUE("user_id","share_id","month"),
	CONSTRAINT "fuel_months_pot_positive" CHECK ("fuel_months"."pot_cents" >= 0),
	CONSTRAINT "fuel_months_first_day" CHECK (extract(day from "fuel_months"."month") = 1)
);
--> statement-breakpoint
CREATE TABLE "fuel_share_categories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"user_id" uuid DEFAULT app_user_id() NOT NULL,
	"share_id" uuid NOT NULL,
	"category_id" uuid NOT NULL,
	CONSTRAINT "fuel_share_categories_category_unique" UNIQUE("user_id","category_id")
);
--> statement-breakpoint
CREATE TABLE "fuel_shares" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"user_id" uuid DEFAULT app_user_id() NOT NULL,
	"contact_id" uuid NOT NULL,
	"mode" "fuel_share_mode" DEFAULT 'half' NOT NULL,
	"contact_bps" integer,
	"starts_on" date NOT NULL,
	"debt_raw_label" text,
	"debt_merchant" text,
	CONSTRAINT "fuel_shares_contact_unique" UNIQUE("user_id","contact_id"),
	CONSTRAINT "fuel_shares_percent_set" CHECK (("fuel_shares"."mode" = 'percent') = ("fuel_shares"."contact_bps" is not null)),
	CONSTRAINT "fuel_shares_percent_range" CHECK ("fuel_shares"."contact_bps" is null or ("fuel_shares"."contact_bps" >= 0 and "fuel_shares"."contact_bps" <= 10000)),
	CONSTRAINT "fuel_shares_starts_on_month" CHECK (extract(day from "fuel_shares"."starts_on") = 1)
);
--> statement-breakpoint
CREATE TABLE "fuel_trips" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"user_id" uuid DEFAULT app_user_id() NOT NULL,
	"share_id" uuid NOT NULL,
	"car_id" uuid NOT NULL,
	"trip_on" date NOT NULL,
	"km" integer NOT NULL,
	CONSTRAINT "fuel_trips_km_range" CHECK ("fuel_trips"."km" > 0 and "fuel_trips"."km" <= 5000)
);
--> statement-breakpoint
ALTER TABLE "cars" ADD CONSTRAINT "cars_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cars" ADD CONSTRAINT "cars_share_id_fuel_shares_id_fk" FOREIGN KEY ("share_id") REFERENCES "public"."fuel_shares"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fuel_fill_cars" ADD CONSTRAINT "fuel_fill_cars_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fuel_fill_cars" ADD CONSTRAINT "fuel_fill_cars_transaction_id_transactions_id_fk" FOREIGN KEY ("transaction_id") REFERENCES "public"."transactions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fuel_fill_cars" ADD CONSTRAINT "fuel_fill_cars_car_id_cars_id_fk" FOREIGN KEY ("car_id") REFERENCES "public"."cars"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fuel_months" ADD CONSTRAINT "fuel_months_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fuel_months" ADD CONSTRAINT "fuel_months_share_id_fuel_shares_id_fk" FOREIGN KEY ("share_id") REFERENCES "public"."fuel_shares"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fuel_share_categories" ADD CONSTRAINT "fuel_share_categories_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fuel_share_categories" ADD CONSTRAINT "fuel_share_categories_share_id_fuel_shares_id_fk" FOREIGN KEY ("share_id") REFERENCES "public"."fuel_shares"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fuel_share_categories" ADD CONSTRAINT "fuel_share_categories_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fuel_shares" ADD CONSTRAINT "fuel_shares_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fuel_shares" ADD CONSTRAINT "fuel_shares_contact_id_contacts_id_fk" FOREIGN KEY ("contact_id") REFERENCES "public"."contacts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fuel_trips" ADD CONSTRAINT "fuel_trips_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fuel_trips" ADD CONSTRAINT "fuel_trips_share_id_fuel_shares_id_fk" FOREIGN KEY ("share_id") REFERENCES "public"."fuel_shares"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fuel_trips" ADD CONSTRAINT "fuel_trips_car_id_cars_id_fk" FOREIGN KEY ("car_id") REFERENCES "public"."cars"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "cars_share_id_index" ON "cars" USING btree ("share_id");--> statement-breakpoint
CREATE INDEX "fuel_fill_cars_car_id_index" ON "fuel_fill_cars" USING btree ("car_id");--> statement-breakpoint
CREATE INDEX "fuel_share_categories_share_id_index" ON "fuel_share_categories" USING btree ("share_id");--> statement-breakpoint
CREATE INDEX "fuel_trips_share_id_index" ON "fuel_trips" USING btree ("share_id");--> statement-breakpoint
CREATE INDEX "fuel_trips_car_id_index" ON "fuel_trips" USING btree ("car_id");--> statement-breakpoint
-- Composite keys (ADR 0009): every row names parents of its own owner; a
-- trip's car is a car of the trip's own share.
ALTER TABLE "fuel_shares" ADD CONSTRAINT "fuel_shares_id_owner_unique" UNIQUE ("id", "user_id");--> statement-breakpoint
ALTER TABLE "cars" ADD CONSTRAINT "cars_id_owner_unique" UNIQUE ("id", "user_id");--> statement-breakpoint
ALTER TABLE "cars" ADD CONSTRAINT "cars_id_share_owner_unique" UNIQUE ("id", "share_id", "user_id");--> statement-breakpoint
ALTER TABLE "fuel_shares" ADD CONSTRAINT "fuel_shares_contact_id_owner_fk" FOREIGN KEY ("contact_id", "user_id") REFERENCES "contacts" ("id", "user_id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "fuel_share_categories" ADD CONSTRAINT "fuel_share_categories_share_id_owner_fk" FOREIGN KEY ("share_id", "user_id") REFERENCES "fuel_shares" ("id", "user_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "fuel_share_categories" ADD CONSTRAINT "fuel_share_categories_category_id_owner_fk" FOREIGN KEY ("category_id", "user_id") REFERENCES "categories" ("id", "user_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "cars" ADD CONSTRAINT "cars_share_id_owner_fk" FOREIGN KEY ("share_id", "user_id") REFERENCES "fuel_shares" ("id", "user_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "fuel_fill_cars" ADD CONSTRAINT "fuel_fill_cars_transaction_id_owner_fk" FOREIGN KEY ("transaction_id", "user_id") REFERENCES "transactions" ("id", "user_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "fuel_fill_cars" ADD CONSTRAINT "fuel_fill_cars_car_id_owner_fk" FOREIGN KEY ("car_id", "user_id") REFERENCES "cars" ("id", "user_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "fuel_trips" ADD CONSTRAINT "fuel_trips_share_id_owner_fk" FOREIGN KEY ("share_id", "user_id") REFERENCES "fuel_shares" ("id", "user_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "fuel_trips" ADD CONSTRAINT "fuel_trips_car_id_owner_fk" FOREIGN KEY ("car_id", "user_id") REFERENCES "cars" ("id", "user_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "fuel_trips" ADD CONSTRAINT "fuel_trips_car_of_share_fk" FOREIGN KEY ("car_id", "share_id", "user_id") REFERENCES "cars" ("id", "share_id", "user_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "fuel_months" ADD CONSTRAINT "fuel_months_share_id_owner_fk" FOREIGN KEY ("share_id", "user_id") REFERENCES "fuel_shares" ("id", "user_id") ON DELETE CASCADE;--> statement-breakpoint
CREATE TRIGGER "fuel_shares_set_updated_at" BEFORE UPDATE ON "fuel_shares" FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
CREATE TRIGGER "fuel_share_categories_set_updated_at" BEFORE UPDATE ON "fuel_share_categories" FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
CREATE TRIGGER "cars_set_updated_at" BEFORE UPDATE ON "cars" FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
CREATE TRIGGER "fuel_fill_cars_set_updated_at" BEFORE UPDATE ON "fuel_fill_cars" FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
CREATE TRIGGER "fuel_trips_set_updated_at" BEFORE UPDATE ON "fuel_trips" FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
CREATE TRIGGER "fuel_months_set_updated_at" BEFORE UPDATE ON "fuel_months" FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
-- Private rows (ADR 0009): each user reads and writes only their own.
ALTER TABLE "fuel_shares" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "fuel_shares" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "fuel_shares_owner" ON "fuel_shares" USING ("user_id" = (SELECT app_user_id())) WITH CHECK ("user_id" = (SELECT app_user_id()));--> statement-breakpoint
CREATE TRIGGER "fuel_shares_not_for_admins" AFTER INSERT ON "fuel_shares" REFERENCING NEW TABLE AS added
  FOR EACH STATEMENT EXECUTE FUNCTION private_rows_not_for_admins();--> statement-breakpoint
ALTER TABLE "fuel_share_categories" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "fuel_share_categories" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "fuel_share_categories_owner" ON "fuel_share_categories" USING ("user_id" = (SELECT app_user_id())) WITH CHECK ("user_id" = (SELECT app_user_id()));--> statement-breakpoint
CREATE TRIGGER "fuel_share_categories_not_for_admins" AFTER INSERT ON "fuel_share_categories" REFERENCING NEW TABLE AS added
  FOR EACH STATEMENT EXECUTE FUNCTION private_rows_not_for_admins();--> statement-breakpoint
ALTER TABLE "cars" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "cars" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "cars_owner" ON "cars" USING ("user_id" = (SELECT app_user_id())) WITH CHECK ("user_id" = (SELECT app_user_id()));--> statement-breakpoint
CREATE TRIGGER "cars_not_for_admins" AFTER INSERT ON "cars" REFERENCING NEW TABLE AS added
  FOR EACH STATEMENT EXECUTE FUNCTION private_rows_not_for_admins();--> statement-breakpoint
ALTER TABLE "fuel_fill_cars" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "fuel_fill_cars" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "fuel_fill_cars_owner" ON "fuel_fill_cars" USING ("user_id" = (SELECT app_user_id())) WITH CHECK ("user_id" = (SELECT app_user_id()));--> statement-breakpoint
CREATE TRIGGER "fuel_fill_cars_not_for_admins" AFTER INSERT ON "fuel_fill_cars" REFERENCING NEW TABLE AS added
  FOR EACH STATEMENT EXECUTE FUNCTION private_rows_not_for_admins();--> statement-breakpoint
ALTER TABLE "fuel_trips" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "fuel_trips" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "fuel_trips_owner" ON "fuel_trips" USING ("user_id" = (SELECT app_user_id())) WITH CHECK ("user_id" = (SELECT app_user_id()));--> statement-breakpoint
CREATE TRIGGER "fuel_trips_not_for_admins" AFTER INSERT ON "fuel_trips" REFERENCING NEW TABLE AS added
  FOR EACH STATEMENT EXECUTE FUNCTION private_rows_not_for_admins();--> statement-breakpoint
ALTER TABLE "fuel_months" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "fuel_months" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "fuel_months_owner" ON "fuel_months" USING ("user_id" = (SELECT app_user_id())) WITH CHECK ("user_id" = (SELECT app_user_id()));--> statement-breakpoint
CREATE TRIGGER "fuel_months_not_for_admins" AFTER INSERT ON "fuel_months" REFERENCING NEW TABLE AS added
  FOR EACH STATEMENT EXECUTE FUNCTION private_rows_not_for_admins();--> statement-breakpoint
-- A pot is filled by expenses: only an expense category feeds it.
CREATE FUNCTION "fuel_share_categories_expense"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM "categories" WHERE "id" = NEW."category_id" AND "kind" = 'expense') THEN
    RAISE EXCEPTION 'a fuel pot is filled by an expense category' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NULL;
END $$;--> statement-breakpoint
CREATE CONSTRAINT TRIGGER "fuel_share_categories_expense"
AFTER INSERT OR UPDATE OF "category_id" ON "fuel_share_categories"
FOR EACH ROW EXECUTE FUNCTION "fuel_share_categories_expense"();--> statement-breakpoint
-- Whatever path makes a category something else than an expense, it stops
-- feeding a pot in the same statement (#367).
CREATE FUNCTION "categories_clear_fuel_shares"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM "fuel_share_categories" WHERE "category_id" = NEW."id";
  RETURN NULL;
END $$;--> statement-breakpoint
CREATE TRIGGER "categories_clear_fuel_shares"
AFTER UPDATE OF "kind" ON "categories"
FOR EACH ROW WHEN (NEW."kind" <> 'expense')
EXECUTE FUNCTION "categories_clear_fuel_shares"();--> statement-breakpoint
-- The registry gains « Essence » under « Dépenses partagées » (ADR 0013).
CREATE OR REPLACE FUNCTION module_registry() RETURNS TABLE (module text, depends_on text[], default_on boolean)
  LANGUAGE sql IMMUTABLE AS $$
  VALUES
    ('assistant', '{}'::text[], false),
    ('subscriptions', '{}'::text[], true),
    ('shared-expenses', '{}'::text[], false),
    ('shared-budget', '{shared-expenses}'::text[], false),
    ('fuel', '{shared-expenses}'::text[], false),
    ('envelopes', '{}'::text[], false),
    ('investments', '{}'::text[], false),
    ('pea', '{investments}'::text[], false),
    ('life-insurance', '{investments}'::text[], false),
    ('securities', '{investments}'::text[], false),
    ('crypto', '{investments}'::text[], false),
    ('documents', '{}'::text[], false),
    ('salary', '{}'::text[], false),
    ('forecast', '{}'::text[], true),
    ('month-close', '{}'::text[], false),
    ('year-review', '{}'::text[], true)
$$;
