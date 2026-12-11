-- #1027: a charge a contact pays every month from her own account, of which
-- the owner owes his part; Capi writes its debt on each due day. New table
-- and two new empty columns on transactions: no existing row changes.
--> statement-breakpoint
CREATE TABLE "contact_charges" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"user_id" uuid DEFAULT app_user_id() NOT NULL,
	"contact_id" uuid NOT NULL,
	"name" text NOT NULL,
	"expected_raw_label" text,
	"expected_merchant" text,
	"category_id" uuid,
	"bill_cents" bigint NOT NULL,
	"part_cents" bigint NOT NULL,
	"day_of_month" smallint NOT NULL,
	"starts_on" date NOT NULL,
	"ended_on" date,
	"charged_through" date,
	CONSTRAINT "contact_charges_bill_positive" CHECK ("contact_charges"."bill_cents" > 0),
	CONSTRAINT "contact_charges_part_within_bill" CHECK ("contact_charges"."part_cents" > 0 and "contact_charges"."part_cents" <= "contact_charges"."bill_cents"),
	CONSTRAINT "contact_charges_day_range" CHECK ("contact_charges"."day_of_month" >= 1 and "contact_charges"."day_of_month" <= 31),
	CONSTRAINT "contact_charges_ends_after_start" CHECK ("contact_charges"."ended_on" is null or "contact_charges"."ended_on" > "contact_charges"."starts_on")
);
--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "contact_charge_id" uuid;--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "contact_charge_on" date;--> statement-breakpoint
ALTER TABLE "contact_charges" ADD CONSTRAINT "contact_charges_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contact_charges" ADD CONSTRAINT "contact_charges_contact_id_contacts_id_fk" FOREIGN KEY ("contact_id") REFERENCES "public"."contacts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contact_charges" ADD CONSTRAINT "contact_charges_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "contact_charges_contact_id_index" ON "contact_charges" USING btree ("contact_id");--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_contact_charge_id_contact_charges_id_fk" FOREIGN KEY ("contact_charge_id") REFERENCES "public"."contact_charges"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_contact_charge_occurrence_unique" UNIQUE("user_id","contact_charge_id","contact_charge_on");--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_contact_charge_complete" CHECK (("transactions"."contact_charge_id" is null) = ("transactions"."contact_charge_on" is null));--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_contact_charge_paid_by" CHECK ("transactions"."contact_charge_id" is null or "transactions"."paid_by_contact_id" is not null);--> statement-breakpoint
-- Composite keys (ADR 0009): a charge names a contact and a category of its
-- own owner, a debt names a charge of its own owner.
ALTER TABLE "contact_charges" ADD CONSTRAINT "contact_charges_id_owner_unique" UNIQUE ("id", "user_id");--> statement-breakpoint
ALTER TABLE "contact_charges" ADD CONSTRAINT "contact_charges_contact_id_owner_fk" FOREIGN KEY ("contact_id", "user_id") REFERENCES "contacts" ("id", "user_id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "contact_charges" ADD CONSTRAINT "contact_charges_category_id_owner_fk" FOREIGN KEY ("category_id", "user_id") REFERENCES "categories" ("id", "user_id") ON DELETE SET NULL ("category_id");--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_contact_charge_id_owner_fk" FOREIGN KEY ("contact_charge_id", "user_id") REFERENCES "contact_charges" ("id", "user_id") ON DELETE SET NULL ("contact_charge_id");--> statement-breakpoint
CREATE INDEX "transactions_contact_charge_id_index" ON "transactions" USING btree ("contact_charge_id");--> statement-breakpoint
CREATE TRIGGER "contact_charges_set_updated_at" BEFORE UPDATE ON "contact_charges" FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
-- Private rows (ADR 0009): each user reads and writes only their own.
ALTER TABLE "contact_charges" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "contact_charges" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "contact_charges_owner" ON "contact_charges" USING ("user_id" = (SELECT app_user_id())) WITH CHECK ("user_id" = (SELECT app_user_id()));--> statement-breakpoint
CREATE TRIGGER "contact_charges_not_for_admins" AFTER INSERT ON "contact_charges" REFERENCING NEW TABLE AS added
  FOR EACH STATEMENT EXECUTE FUNCTION private_rows_not_for_admins();--> statement-breakpoint
-- The charge deleted, its debts stay as ordinary « payé pour moi »: the day
-- goes with the link, so `transactions_contact_charge_complete` holds on the
-- foreign keys' SET NULL (and on any write that unlinks it).
CREATE FUNCTION "transactions_contact_charge_unlinked"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."contact_charge_id" IS NULL AND OLD."contact_charge_id" IS NOT NULL THEN
    NEW."contact_charge_on" := NULL;
  END IF;
  RETURN NEW;
END $$;--> statement-breakpoint
CREATE TRIGGER "transactions_contact_charge_unlinked" BEFORE UPDATE OF "contact_charge_id" ON "transactions" FOR EACH ROW EXECUTE FUNCTION "transactions_contact_charge_unlinked"();--> statement-breakpoint
-- A charge's debt is paid by the charge's own contact.
CREATE FUNCTION "transactions_contact_charge_same_contact"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM "contact_charges"
     WHERE "id" = NEW."contact_charge_id" AND "contact_id" = NEW."paid_by_contact_id"
  ) THEN
    RAISE EXCEPTION 'a monthly charge''s debt is paid by its contact' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NULL;
END $$;--> statement-breakpoint
CREATE CONSTRAINT TRIGGER "transactions_contact_charge_same_contact"
AFTER INSERT OR UPDATE OF "contact_charge_id", "paid_by_contact_id" ON "transactions"
FOR EACH ROW WHEN (NEW."contact_charge_id" IS NOT NULL)
EXECUTE FUNCTION "transactions_contact_charge_same_contact"();--> statement-breakpoint
-- A charge paid by a contact is an expense: only an expense category.
CREATE FUNCTION "contact_charges_expense_category"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM "categories" WHERE "id" = NEW."category_id" AND "kind" = 'expense') THEN
    RAISE EXCEPTION 'a monthly charge paid by a contact takes an expense category' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NULL;
END $$;--> statement-breakpoint
CREATE CONSTRAINT TRIGGER "contact_charges_expense_category"
AFTER INSERT OR UPDATE OF "category_id" ON "contact_charges"
FOR EACH ROW WHEN (NEW."category_id" IS NOT NULL)
EXECUTE FUNCTION "contact_charges_expense_category"();--> statement-breakpoint
-- Whatever path makes a category something else than an expense, the
-- charges it held lose it in the same statement (#367).
CREATE FUNCTION "categories_clear_contact_charges"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  UPDATE "contact_charges" SET "category_id" = NULL WHERE "category_id" = NEW."id";
  RETURN NULL;
END $$;--> statement-breakpoint
CREATE TRIGGER "categories_clear_contact_charges"
AFTER UPDATE OF "kind" ON "categories"
FOR EACH ROW WHEN (NEW."kind" <> 'expense')
EXECUTE FUNCTION "categories_clear_contact_charges"();
