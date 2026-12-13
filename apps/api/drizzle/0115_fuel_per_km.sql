ALTER TYPE "public"."fuel_share_mode" ADD VALUE 'per_km';--> statement-breakpoint
CREATE TABLE "fuel_away_months" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"user_id" uuid DEFAULT app_user_id() NOT NULL,
	"share_id" uuid NOT NULL,
	"month" date NOT NULL,
	"driver" "fuel_driver" NOT NULL,
	CONSTRAINT "fuel_away_months_unique" UNIQUE("user_id","share_id","month","driver"),
	CONSTRAINT "fuel_away_months_first_day" CHECK (extract(day from "fuel_away_months"."month") = 1)
);
--> statement-breakpoint
CREATE TABLE "fuel_habits" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"user_id" uuid DEFAULT app_user_id() NOT NULL,
	"share_id" uuid NOT NULL,
	"name" text NOT NULL,
	"driver" "fuel_driver" NOT NULL,
	"car_id" uuid NOT NULL,
	"km" integer NOT NULL,
	"times_per_month" integer NOT NULL,
	CONSTRAINT "fuel_habits_km_range" CHECK ("fuel_habits"."km" > 0 and "fuel_habits"."km" <= 5000),
	CONSTRAINT "fuel_habits_times_range" CHECK ("fuel_habits"."times_per_month" >= 0 and "fuel_habits"."times_per_month" <= 200)
);
--> statement-breakpoint
CREATE TABLE "fuel_trip_extras" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"user_id" uuid DEFAULT app_user_id() NOT NULL,
	"share_id" uuid NOT NULL,
	"habit_id" uuid NOT NULL,
	"month" date NOT NULL,
	"car_id" uuid,
	CONSTRAINT "fuel_trip_extras_first_day" CHECK (extract(day from "fuel_trip_extras"."month") = 1)
);
--> statement-breakpoint
ALTER TABLE "fuel_away_months" ADD CONSTRAINT "fuel_away_months_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fuel_away_months" ADD CONSTRAINT "fuel_away_months_share_id_fuel_shares_id_fk" FOREIGN KEY ("share_id") REFERENCES "public"."fuel_shares"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fuel_habits" ADD CONSTRAINT "fuel_habits_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fuel_habits" ADD CONSTRAINT "fuel_habits_share_id_fuel_shares_id_fk" FOREIGN KEY ("share_id") REFERENCES "public"."fuel_shares"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fuel_habits" ADD CONSTRAINT "fuel_habits_car_id_cars_id_fk" FOREIGN KEY ("car_id") REFERENCES "public"."cars"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fuel_trip_extras" ADD CONSTRAINT "fuel_trip_extras_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fuel_trip_extras" ADD CONSTRAINT "fuel_trip_extras_share_id_fuel_shares_id_fk" FOREIGN KEY ("share_id") REFERENCES "public"."fuel_shares"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fuel_trip_extras" ADD CONSTRAINT "fuel_trip_extras_habit_id_fuel_habits_id_fk" FOREIGN KEY ("habit_id") REFERENCES "public"."fuel_habits"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fuel_trip_extras" ADD CONSTRAINT "fuel_trip_extras_car_id_cars_id_fk" FOREIGN KEY ("car_id") REFERENCES "public"."cars"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "fuel_habits_share_id_index" ON "fuel_habits" USING btree ("share_id");--> statement-breakpoint
CREATE INDEX "fuel_habits_car_id_index" ON "fuel_habits" USING btree ("car_id");--> statement-breakpoint
CREATE INDEX "fuel_trip_extras_share_id_month_index" ON "fuel_trip_extras" USING btree ("share_id","month");--> statement-breakpoint
CREATE INDEX "fuel_trip_extras_habit_id_index" ON "fuel_trip_extras" USING btree ("habit_id");--> statement-breakpoint
CREATE INDEX "fuel_trip_extras_car_id_index" ON "fuel_trip_extras" USING btree ("car_id");--> statement-breakpoint
-- Composite keys (ADR 0009): every row names parents of its own owner; a
-- habit's car, an extra's habit and car are of the row's own share.
ALTER TABLE "fuel_habits" ADD CONSTRAINT "fuel_habits_id_owner_unique" UNIQUE ("id", "user_id");--> statement-breakpoint
ALTER TABLE "fuel_habits" ADD CONSTRAINT "fuel_habits_id_share_owner_unique" UNIQUE ("id", "share_id", "user_id");--> statement-breakpoint
ALTER TABLE "fuel_habits" ADD CONSTRAINT "fuel_habits_car_id_owner_fk" FOREIGN KEY ("car_id", "user_id") REFERENCES "cars" ("id", "user_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "fuel_trip_extras" ADD CONSTRAINT "fuel_trip_extras_habit_id_owner_fk" FOREIGN KEY ("habit_id", "user_id") REFERENCES "fuel_habits" ("id", "user_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "fuel_trip_extras" ADD CONSTRAINT "fuel_trip_extras_car_id_owner_fk" FOREIGN KEY ("car_id", "user_id") REFERENCES "cars" ("id", "user_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "fuel_habits" ADD CONSTRAINT "fuel_habits_share_id_owner_fk" FOREIGN KEY ("share_id", "user_id") REFERENCES "fuel_shares" ("id", "user_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "fuel_habits" ADD CONSTRAINT "fuel_habits_car_of_share_fk" FOREIGN KEY ("car_id", "share_id", "user_id") REFERENCES "cars" ("id", "share_id", "user_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "fuel_trip_extras" ADD CONSTRAINT "fuel_trip_extras_share_id_owner_fk" FOREIGN KEY ("share_id", "user_id") REFERENCES "fuel_shares" ("id", "user_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "fuel_trip_extras" ADD CONSTRAINT "fuel_trip_extras_habit_of_share_fk" FOREIGN KEY ("habit_id", "share_id", "user_id") REFERENCES "fuel_habits" ("id", "share_id", "user_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "fuel_trip_extras" ADD CONSTRAINT "fuel_trip_extras_car_of_share_fk" FOREIGN KEY ("car_id", "share_id", "user_id") REFERENCES "cars" ("id", "share_id", "user_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "fuel_away_months" ADD CONSTRAINT "fuel_away_months_share_id_owner_fk" FOREIGN KEY ("share_id", "user_id") REFERENCES "fuel_shares" ("id", "user_id") ON DELETE CASCADE;--> statement-breakpoint
-- Names under the user's key (#746): no clear text once the user moved, at
-- most 60 characters while clear. Car names (#963) get the same rule.
ALTER TABLE "fuel_habits" ADD CONSTRAINT "fuel_habits_name_length" CHECK ("name" LIKE 'ut:v1:%' OR char_length("name") <= 60);--> statement-breakpoint
CREATE TRIGGER "fuel_habits_user_text" BEFORE INSERT OR UPDATE OF "name" ON "fuel_habits" FOR EACH ROW EXECUTE FUNCTION refuse_clear_user_text('name');--> statement-breakpoint
CREATE TRIGGER "cars_user_text" BEFORE INSERT OR UPDATE OF "name" ON "cars" FOR EACH ROW EXECUTE FUNCTION refuse_clear_user_text('name');--> statement-breakpoint
CREATE TRIGGER "fuel_habits_set_updated_at" BEFORE UPDATE ON "fuel_habits" FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
CREATE TRIGGER "fuel_trip_extras_set_updated_at" BEFORE UPDATE ON "fuel_trip_extras" FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
CREATE TRIGGER "fuel_away_months_set_updated_at" BEFORE UPDATE ON "fuel_away_months" FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
-- Private rows (ADR 0009): each user reads and writes only their own.
ALTER TABLE "fuel_habits" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "fuel_habits" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "fuel_habits_owner" ON "fuel_habits" USING ("user_id" = (SELECT app_user_id())) WITH CHECK ("user_id" = (SELECT app_user_id()));--> statement-breakpoint
CREATE TRIGGER "fuel_habits_not_for_admins" AFTER INSERT ON "fuel_habits" REFERENCING NEW TABLE AS added
  FOR EACH STATEMENT EXECUTE FUNCTION private_rows_not_for_admins();--> statement-breakpoint
ALTER TABLE "fuel_trip_extras" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "fuel_trip_extras" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "fuel_trip_extras_owner" ON "fuel_trip_extras" USING ("user_id" = (SELECT app_user_id())) WITH CHECK ("user_id" = (SELECT app_user_id()));--> statement-breakpoint
CREATE TRIGGER "fuel_trip_extras_not_for_admins" AFTER INSERT ON "fuel_trip_extras" REFERENCING NEW TABLE AS added
  FOR EACH STATEMENT EXECUTE FUNCTION private_rows_not_for_admins();--> statement-breakpoint
ALTER TABLE "fuel_away_months" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "fuel_away_months" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "fuel_away_months_owner" ON "fuel_away_months" USING ("user_id" = (SELECT app_user_id())) WITH CHECK ("user_id" = (SELECT app_user_id()));--> statement-breakpoint
CREATE TRIGGER "fuel_away_months_not_for_admins" AFTER INSERT ON "fuel_away_months" REFERENCING NEW TABLE AS added
  FOR EACH STATEMENT EXECUTE FUNCTION private_rows_not_for_admins();--> statement-breakpoint
-- A month shared out is never computed again: its exceptions can no longer
-- be added, changed or removed (a parent's removal still takes them along).
CREATE FUNCTION "fuel_month_exceptions_open"() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  row jsonb;
BEGIN
  IF TG_OP = 'DELETE' THEN
    row := to_jsonb(OLD);
    -- A cascade from the share, the habit or the car: the parent is gone.
    IF NOT EXISTS (SELECT 1 FROM "fuel_shares" WHERE "id" = (row ->> 'share_id')::uuid)
      OR (row ? 'habit_id' AND NOT EXISTS (SELECT 1 FROM "fuel_habits" WHERE "id" = (row ->> 'habit_id')::uuid))
      OR (row ->> 'car_id' IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "cars" WHERE "id" = (row ->> 'car_id')::uuid))
    THEN
      RETURN OLD;
    END IF;
  ELSE
    row := to_jsonb(NEW);
  END IF;
  IF EXISTS (
    SELECT 1 FROM "fuel_months" m
     WHERE m."share_id" = (row ->> 'share_id')::uuid AND m."month" = (row ->> 'month')::date
  ) THEN
    RAISE EXCEPTION 'that fuel month is already shared out' USING ERRCODE = 'check_violation';
  END IF;
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END $$;--> statement-breakpoint
CREATE TRIGGER "fuel_trip_extras_open_month" BEFORE INSERT OR UPDATE OR DELETE ON "fuel_trip_extras"
FOR EACH ROW EXECUTE FUNCTION "fuel_month_exceptions_open"();--> statement-breakpoint
CREATE TRIGGER "fuel_away_months_open_month" BEFORE INSERT OR UPDATE OR DELETE ON "fuel_away_months"
FOR EACH ROW EXECUTE FUNCTION "fuel_month_exceptions_open"();
