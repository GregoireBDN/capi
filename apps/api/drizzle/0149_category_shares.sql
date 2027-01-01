-- #1879 a usual share of expenses with someone (« 60-40 »): a person's usual
-- part, the categories shared with them, « Juste pour moi » on an expense or
-- a subscription (or whatever sharing he set by hand), and the shares a
-- category makes by itself. No existing row
-- changes: everybody's usual part is half, nothing is shared.
--> statement-breakpoint
ALTER TYPE "public"."receivable_origin" ADD VALUE 'category';--> statement-breakpoint
CREATE TABLE "category_shares" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"user_id" uuid DEFAULT app_user_id() NOT NULL,
	"category_id" uuid NOT NULL,
	"contact_id" uuid NOT NULL,
	"bps" smallint,
	"starts_on" date NOT NULL,
	CONSTRAINT "category_shares_category_contact_unique" UNIQUE("user_id","category_id","contact_id"),
	CONSTRAINT "category_shares_bps_range" CHECK ("category_shares"."bps" is null or ("category_shares"."bps" >= 1 and "category_shares"."bps" <= 10000)),
	CONSTRAINT "category_shares_starts_on_month" CHECK (extract(day from "category_shares"."starts_on") = 1)
);
--> statement-breakpoint
ALTER TABLE "receivables" DROP CONSTRAINT "receivables_transaction_contact_unique";--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "sharing_by_hand" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "recurring_items" ADD COLUMN "just_for_me" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "contacts" ADD COLUMN "usual_share_bps" smallint DEFAULT 5000 NOT NULL;--> statement-breakpoint
ALTER TABLE "receivables" ADD COLUMN "category_share_id" uuid;--> statement-breakpoint
ALTER TABLE "category_shares" ADD CONSTRAINT "category_shares_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "category_shares" ADD CONSTRAINT "category_shares_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "category_shares" ADD CONSTRAINT "category_shares_contact_id_contacts_id_fk" FOREIGN KEY ("contact_id") REFERENCES "public"."contacts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "category_shares_contact_id_index" ON "category_shares" USING btree ("contact_id");--> statement-breakpoint
ALTER TABLE "receivables" ADD CONSTRAINT "receivables_category_share_id_category_shares_id_fk" FOREIGN KEY ("category_share_id") REFERENCES "public"."category_shares"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "receivables_category_share_id_index" ON "receivables" USING btree ("category_share_id");--> statement-breakpoint
ALTER TABLE "receivables" ADD CONSTRAINT "receivables_line_contact_unique" UNIQUE NULLS NOT DISTINCT("transaction_id","split_id","contact_id");--> statement-breakpoint
ALTER TABLE "recurring_items" ADD CONSTRAINT "recurring_items_just_for_me_not_shared" CHECK (not "recurring_items"."just_for_me" or "recurring_items"."share_contact_id" is null);--> statement-breakpoint
ALTER TABLE "contacts" ADD CONSTRAINT "contacts_usual_share_range" CHECK ("contacts"."usual_share_bps" >= 1 and "contacts"."usual_share_bps" <= 10000);--> statement-breakpoint
ALTER TABLE "receivables" ADD CONSTRAINT "receivables_category_share_origin" CHECK ("receivables"."category_share_id" is null or "receivables"."origin"::text = 'category');--> statement-breakpoint
-- Composite keys (ADR 0009): every row names parents of its own owner, and a
-- category's share is owed by the person the category is shared with.
ALTER TABLE "category_shares" ADD CONSTRAINT "category_shares_id_owner_unique" UNIQUE ("id", "user_id");--> statement-breakpoint
ALTER TABLE "category_shares" ADD CONSTRAINT "category_shares_id_contact_owner_unique" UNIQUE ("id", "contact_id", "user_id");--> statement-breakpoint
ALTER TABLE "category_shares" ADD CONSTRAINT "category_shares_category_id_owner_fk" FOREIGN KEY ("category_id", "user_id") REFERENCES "categories" ("id", "user_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "category_shares" ADD CONSTRAINT "category_shares_contact_id_owner_fk" FOREIGN KEY ("contact_id", "user_id") REFERENCES "contacts" ("id", "user_id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "receivables" ADD CONSTRAINT "receivables_category_share_id_owner_fk" FOREIGN KEY ("category_share_id", "user_id") REFERENCES "category_shares" ("id", "user_id") ON DELETE SET NULL ("category_share_id");--> statement-breakpoint
ALTER TABLE "receivables" ADD CONSTRAINT "receivables_category_share_contact_fk" FOREIGN KEY ("category_share_id", "contact_id", "user_id") REFERENCES "category_shares" ("id", "contact_id", "user_id") ON DELETE SET NULL ("category_share_id");--> statement-breakpoint
CREATE TRIGGER "category_shares_set_updated_at" BEFORE UPDATE ON "category_shares" FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
-- Private rows (ADR 0009): each user reads and writes only their own.
ALTER TABLE "category_shares" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "category_shares" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "category_shares_owner" ON "category_shares" USING ("user_id" = (SELECT app_user_id())) WITH CHECK ("user_id" = (SELECT app_user_id()));--> statement-breakpoint
CREATE TRIGGER "category_shares_not_for_admins" AFTER INSERT ON "category_shares" REFERENCING NEW TABLE AS added
  FOR EACH STATEMENT EXECUTE FUNCTION private_rows_not_for_admins();--> statement-breakpoint
-- Only an expense category is shared, never one that already fills a fuel
-- pot (its expenses would be split twice), and never with someone archived.
CREATE FUNCTION "category_shares_allowed"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM "categories" WHERE "id" = NEW."category_id" AND "kind" = 'expense') THEN
    RAISE EXCEPTION 'only an expense category is shared'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'category_shares_expense';
  END IF;
  IF EXISTS (SELECT 1 FROM "fuel_share_categories" WHERE "category_id" = NEW."category_id") THEN
    RAISE EXCEPTION 'a category that fills a fuel pot is not shared again'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'category_shares_not_fuel';
  END IF;
  IF EXISTS (SELECT 1 FROM "contacts" WHERE "id" = NEW."contact_id" AND "archived_at" IS NOT NULL) THEN
    RAISE EXCEPTION 'an archived contact shares nothing new'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'category_shares_contact_open';
  END IF;
  RETURN NULL;
END $$;--> statement-breakpoint
CREATE CONSTRAINT TRIGGER "category_shares_allowed"
AFTER INSERT OR UPDATE OF "category_id", "contact_id" ON "category_shares"
FOR EACH ROW EXECUTE FUNCTION "category_shares_allowed"();--> statement-breakpoint
CREATE FUNCTION "fuel_share_categories_not_shared"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM "category_shares" WHERE "category_id" = NEW."category_id") THEN
    RAISE EXCEPTION 'a shared category does not fill a fuel pot'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'fuel_share_categories_not_shared';
  END IF;
  RETURN NULL;
END $$;--> statement-breakpoint
CREATE CONSTRAINT TRIGGER "fuel_share_categories_not_shared"
AFTER INSERT OR UPDATE OF "category_id" ON "fuel_share_categories"
FOR EACH ROW EXECUTE FUNCTION "fuel_share_categories_not_shared"();--> statement-breakpoint
-- Whatever path makes a category something else than an expense, or archives
-- a person, its sharing stops in the same statement (#367). The shares
-- already made stay (`ON DELETE SET NULL`).
CREATE FUNCTION "categories_stop_sharing"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM "category_shares" WHERE "category_id" = NEW."id";
  RETURN NULL;
END $$;--> statement-breakpoint
CREATE TRIGGER "categories_stop_sharing"
AFTER UPDATE OF "kind" ON "categories"
FOR EACH ROW WHEN (NEW."kind" <> 'expense')
EXECUTE FUNCTION "categories_stop_sharing"();--> statement-breakpoint
CREATE FUNCTION "contacts_archived_stop_sharing"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM "category_shares" WHERE "contact_id" = NEW."id";
  RETURN NULL;
END $$;--> statement-breakpoint
CREATE TRIGGER "contacts_archived_stop_sharing"
AFTER UPDATE OF "archived_at" ON "contacts"
FOR EACH ROW WHEN (NEW."archived_at" IS NOT NULL)
EXECUTE FUNCTION "contacts_archived_stop_sharing"();--> statement-breakpoint
-- The parts of one category never exceed the whole, usual parts included:
-- checked when a part or a person's usual part changes, at the end of the
-- transaction (« 60-40 » turned into « 40-60 » passes through 80-60).
CREATE FUNCTION "category_shares_within_whole"() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  shared uuid;
BEGIN
  FOR shared IN
    SELECT "category_id" FROM "category_shares"
    WHERE CASE TG_TABLE_NAME WHEN 'contacts' THEN "contact_id" = NEW."id" ELSE "id" = NEW."id" END
    ORDER BY "category_id"
  LOOP
    PERFORM 1 FROM "categories" WHERE "id" = shared FOR UPDATE;
    IF (
      SELECT sum(coalesce(s."bps", c."usual_share_bps"))
      FROM "category_shares" s JOIN "contacts" c ON c."id" = s."contact_id"
      WHERE s."category_id" = shared
    ) > 10000 THEN
      RAISE EXCEPTION 'the parts of a shared category exceed the whole'
        USING ERRCODE = 'check_violation', CONSTRAINT = 'category_shares_within_whole';
    END IF;
  END LOOP;
  RETURN NULL;
END $$;--> statement-breakpoint
CREATE CONSTRAINT TRIGGER "category_shares_within_whole"
AFTER INSERT OR UPDATE OF "bps", "contact_id", "category_id" ON "category_shares"
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION "category_shares_within_whole"();--> statement-breakpoint
CREATE CONSTRAINT TRIGGER "contacts_usual_share_within_whole"
AFTER UPDATE OF "usual_share_bps" ON "contacts"
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION "category_shares_within_whole"();--> statement-breakpoint
-- A share made by a category follows its expense: whatever path files the
-- expense elsewhere, it goes in the same statement, unless something was
-- repaid or let go on it (#438). `applyCategoryShares` then makes the new
-- category's, if it is shared.
CREATE FUNCTION "transactions_release_category_shares"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM "receivables" r
  USING "category_shares" s
  WHERE r."transaction_id" = NEW."id"
    AND r."split_id" IS NULL
    AND s."id" = r."category_share_id"
    AND (NEW."kind" <> 'expense' OR s."category_id" IS DISTINCT FROM NEW."category_id")
    AND r."forgiven_cents" = 0
    AND NOT EXISTS (SELECT 1 FROM "receivable_payments" p WHERE p."receivable_id" = r."id");
  RETURN NULL;
END $$;--> statement-breakpoint
CREATE TRIGGER "transactions_release_category_shares"
AFTER UPDATE OF "category_id", "kind" ON "transactions"
FOR EACH ROW WHEN (OLD."category_id" IS DISTINCT FROM NEW."category_id" OR OLD."kind" <> NEW."kind")
EXECUTE FUNCTION "transactions_release_category_shares"();--> statement-breakpoint
-- What the owner decided himself is never shared by a category: no share
-- made by one on an expense whose sharing was set by hand.
CREATE FUNCTION "sharing_by_hand_kept"() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  decided uuid := CASE TG_TABLE_NAME WHEN 'receivables' THEN (to_jsonb(NEW) ->> 'transaction_id')::uuid ELSE NEW."id" END;
BEGIN
  IF EXISTS (
    SELECT 1 FROM "receivables" r JOIN "transactions" t ON t."id" = r."transaction_id"
    WHERE t."id" = decided AND t."sharing_by_hand" AND r."category_share_id" IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'an expense whose sharing was set by hand is not shared by its category'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'transactions_sharing_by_hand_kept';
  END IF;
  RETURN NULL;
END $$;--> statement-breakpoint
CREATE CONSTRAINT TRIGGER "receivables_sharing_by_hand_kept"
AFTER INSERT OR UPDATE OF "category_share_id", "transaction_id" ON "receivables"
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW WHEN (NEW."category_share_id" IS NOT NULL)
EXECUTE FUNCTION "sharing_by_hand_kept"();--> statement-breakpoint
CREATE CONSTRAINT TRIGGER "transactions_sharing_by_hand_kept"
AFTER UPDATE OF "sharing_by_hand" ON "transactions"
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW WHEN (NEW."sharing_by_hand")
EXECUTE FUNCTION "sharing_by_hand_kept"();
