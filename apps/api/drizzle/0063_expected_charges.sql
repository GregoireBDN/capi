ALTER TABLE "transactions" ADD COLUMN "expected_recurring_item_id" uuid;--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "expected_on" date;--> statement-breakpoint
ALTER TABLE "recurring_items" ADD COLUMN "creates_expected" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "recurring_items" ADD COLUMN "expected_through" date;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_expected_recurring_item_id_recurring_items_id_fk" FOREIGN KEY ("expected_recurring_item_id") REFERENCES "public"."recurring_items"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_expected_occurrence_unique" UNIQUE("user_id","expected_recurring_item_id","expected_on");--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_expected_link_complete" CHECK (("transactions"."expected_recurring_item_id" is null) = ("transactions"."expected_on" is null));--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_expected_only_manual" CHECK ("transactions"."expected_recurring_item_id" is null or "transactions"."manual");--> statement-breakpoint
-- #661: the link never crosses owners (ADR 0009), like `prepaid_item_id`.
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_expected_recurring_item_id_owner_fk" FOREIGN KEY ("expected_recurring_item_id", "user_id") REFERENCES "recurring_items" ("id", "user_id") ON DELETE SET NULL ("expected_recurring_item_id");
--> statement-breakpoint
-- The subscription deleted, its expected charge stays as an ordinary manual
-- row: the date goes with the link, so `transactions_expected_link_complete`
-- holds on the foreign keys' SET NULL (and on any write that unlinks it).
CREATE OR REPLACE FUNCTION transactions_expected_unlinked() RETURNS trigger
  LANGUAGE plpgsql
  AS $$
  BEGIN
    IF NEW."expected_recurring_item_id" IS NULL AND OLD."expected_recurring_item_id" IS NOT NULL THEN
      NEW."expected_on" := NULL;
    END IF;
    RETURN NEW;
  END
  $$;
--> statement-breakpoint
CREATE TRIGGER "transactions_expected_unlinked" BEFORE UPDATE OF "expected_recurring_item_id" ON "transactions" FOR EACH ROW EXECUTE FUNCTION transactions_expected_unlinked();
