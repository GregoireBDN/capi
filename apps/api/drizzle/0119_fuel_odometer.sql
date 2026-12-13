CREATE TABLE "fuel_odometer_readings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"user_id" uuid DEFAULT app_user_id() NOT NULL,
	"transaction_id" uuid NOT NULL,
	"car_id" uuid NOT NULL,
	"read_on" date NOT NULL,
	"km" integer NOT NULL,
	CONSTRAINT "fuel_odometer_readings_transaction_unique" UNIQUE("user_id","transaction_id"),
	CONSTRAINT "fuel_odometer_readings_km_range" CHECK ("fuel_odometer_readings"."km" >= 0 and "fuel_odometer_readings"."km" <= 9999999)
);
--> statement-breakpoint
ALTER TABLE "fuel_months" ADD COLUMN "odometer_check" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "fuel_shares" ADD COLUMN "odometer_check" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "fuel_odometer_readings" ADD CONSTRAINT "fuel_odometer_readings_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fuel_odometer_readings" ADD CONSTRAINT "fuel_odometer_readings_transaction_id_transactions_id_fk" FOREIGN KEY ("transaction_id") REFERENCES "public"."transactions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fuel_odometer_readings" ADD CONSTRAINT "fuel_odometer_readings_car_id_cars_id_fk" FOREIGN KEY ("car_id") REFERENCES "public"."cars"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "fuel_odometer_readings_car_id_read_on_index" ON "fuel_odometer_readings" USING btree ("car_id","read_on");--> statement-breakpoint
-- Composite keys (ADR 0009): a reading names a fill and a car of its own owner.
ALTER TABLE "fuel_odometer_readings" ADD CONSTRAINT "fuel_odometer_readings_transaction_id_owner_fk" FOREIGN KEY ("transaction_id", "user_id") REFERENCES "transactions" ("id", "user_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "fuel_odometer_readings" ADD CONSTRAINT "fuel_odometer_readings_car_id_owner_fk" FOREIGN KEY ("car_id", "user_id") REFERENCES "cars" ("id", "user_id") ON DELETE CASCADE;--> statement-breakpoint
CREATE TRIGGER "fuel_odometer_readings_set_updated_at" BEFORE UPDATE ON "fuel_odometer_readings" FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
-- Private rows (ADR 0009): each user reads and writes only their own.
ALTER TABLE "fuel_odometer_readings" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "fuel_odometer_readings" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "fuel_odometer_readings_owner" ON "fuel_odometer_readings" USING ("user_id" = (SELECT app_user_id())) WITH CHECK ("user_id" = (SELECT app_user_id()));--> statement-breakpoint
CREATE TRIGGER "fuel_odometer_readings_not_for_admins" AFTER INSERT ON "fuel_odometer_readings" REFERENCING NEW TABLE AS added
  FOR EACH STATEMENT EXECUTE FUNCTION private_rows_not_for_admins();--> statement-breakpoint
-- A reading's date is its fill's booking date, and a car's readings never
-- go down with time: one lower than an earlier reading of the same car (or
-- higher than a later one) is refused. Same day: any order.
CREATE FUNCTION "fuel_odometer_readings_in_order"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  SELECT t."booking_date" INTO NEW."read_on"
    FROM "transactions" t WHERE t."id" = NEW."transaction_id";
  PERFORM pg_advisory_xact_lock(hashtext('fuel_odometer:' || NEW."car_id"::text));
  IF EXISTS (
    SELECT 1 FROM "fuel_odometer_readings" r
     WHERE r."car_id" = NEW."car_id" AND r."id" <> NEW."id"
       AND ((r."read_on" < NEW."read_on" AND r."km" > NEW."km")
         OR (r."read_on" > NEW."read_on" AND r."km" < NEW."km"))
  ) THEN
    RAISE EXCEPTION 'an odometer reading is lower than an earlier one of the same car' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;--> statement-breakpoint
CREATE TRIGGER "fuel_odometer_readings_in_order" BEFORE INSERT OR UPDATE OF "car_id", "km", "transaction_id", "read_on" ON "fuel_odometer_readings"
FOR EACH ROW EXECUTE FUNCTION "fuel_odometer_readings_in_order"();--> statement-breakpoint
-- A fill moved to another day takes its reading along (and its order check).
CREATE FUNCTION "fuel_odometer_follow_fill_date"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  UPDATE "fuel_odometer_readings" SET "read_on" = NEW."booking_date"
   WHERE "transaction_id" = NEW."id" AND "read_on" <> NEW."booking_date";
  RETURN NEW;
END $$;--> statement-breakpoint
CREATE TRIGGER "transactions_fuel_odometer_date" AFTER UPDATE OF "booking_date" ON "transactions"
FOR EACH ROW WHEN (OLD."booking_date" IS DISTINCT FROM NEW."booking_date") EXECUTE FUNCTION "fuel_odometer_follow_fill_date"();
