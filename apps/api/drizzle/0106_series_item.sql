ALTER TABLE "transactions" ADD COLUMN "series_item_id" uuid;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_series_item_id_recurring_items_id_fk" FOREIGN KEY ("series_item_id") REFERENCES "public"."recurring_items"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "transactions_series_item_id_index" ON "transactions" USING btree ("series_item_id");--> statement-breakpoint
-- #938: a row joined to a series by hand is a bank row, never a manual one.
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_series_item_only_on_bank_rows" CHECK ("transactions"."series_item_id" is null or not "transactions"."manual");--> statement-breakpoint
-- #555: a link never crosses owners.
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_series_item_id_owner_fk" FOREIGN KEY ("series_item_id", "user_id") REFERENCES "recurring_items" ("id", "user_id") ON DELETE SET NULL ("series_item_id");--> statement-breakpoint
-- #938: a row joins a series of its own account only (a series is an
-- account + a merchant key), checked on every link and every account change.
CREATE OR REPLACE FUNCTION transactions_series_item_same_account() RETURNS trigger
  LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.series_item_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM recurring_items i
    WHERE i.id = NEW.series_item_id AND i.account_id IS NOT DISTINCT FROM NEW.account_id
  ) THEN
    RAISE EXCEPTION 'a transaction joins a series of its own account only'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;--> statement-breakpoint
CREATE TRIGGER "transactions_series_item_same_account"
  BEFORE INSERT OR UPDATE OF series_item_id, account_id ON "transactions"
  FOR EACH ROW EXECUTE FUNCTION transactions_series_item_same_account();
