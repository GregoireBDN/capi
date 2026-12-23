-- #1376 the recurring item each transaction's bank label names: ids only,
-- kept by a request of the user that holds their key (a detection run, a
-- series made by hand), so that the alerts' job tells a subscription's rows
-- without reading a label (#749). A new private table, empty until each
-- user's next detection run (their next import): no existing rows.
CREATE TABLE "series_rows" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"user_id" uuid DEFAULT app_user_id() NOT NULL,
	"transaction_id" uuid NOT NULL,
	"item_id" uuid NOT NULL,
	CONSTRAINT "series_rows_once" UNIQUE("user_id","transaction_id")
);
--> statement-breakpoint
ALTER TABLE "series_rows" ADD CONSTRAINT "series_rows_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "series_rows" ADD CONSTRAINT "series_rows_transaction_id_transactions_id_fk" FOREIGN KEY ("transaction_id") REFERENCES "public"."transactions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "series_rows" ADD CONSTRAINT "series_rows_item_id_recurring_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."recurring_items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "series_rows_transaction_id_index" ON "series_rows" USING btree ("transaction_id");--> statement-breakpoint
CREATE INDEX "series_rows_item_id_index" ON "series_rows" USING btree ("item_id");--> statement-breakpoint
-- Composite keys (ADR 0009): a kept row and its item are their owner's.
ALTER TABLE "series_rows" ADD CONSTRAINT "series_rows_transaction_id_owner_fk" FOREIGN KEY ("transaction_id", "user_id") REFERENCES "transactions" ("id", "user_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "series_rows" ADD CONSTRAINT "series_rows_item_id_owner_fk" FOREIGN KEY ("item_id", "user_id") REFERENCES "recurring_items" ("id", "user_id") ON DELETE CASCADE;--> statement-breakpoint
CREATE TRIGGER "series_rows_set_updated_at" BEFORE UPDATE ON "series_rows" FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
-- #1376: a row is kept to a series of its own account only (a series is an
-- account + a merchant key), as a link by hand is (#938).
CREATE OR REPLACE FUNCTION series_rows_same_account() RETURNS trigger
  LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM transactions t
      JOIN recurring_items i ON i.id = NEW.item_id
    WHERE t.id = NEW.transaction_id AND t.account_id = i.account_id
  ) THEN
    RAISE EXCEPTION 'a transaction is kept to a series of its own account only'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;--> statement-breakpoint
CREATE TRIGGER "series_rows_same_account"
  BEFORE INSERT OR UPDATE OF transaction_id, item_id ON "series_rows"
  FOR EACH ROW EXECUTE FUNCTION series_rows_same_account();--> statement-breakpoint
-- Private rows (ADR 0009): each user reads and writes only their own.
ALTER TABLE "series_rows" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "series_rows" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "series_rows_owner" ON "series_rows" USING ("user_id" = (SELECT app_user_id())) WITH CHECK ("user_id" = (SELECT app_user_id()));--> statement-breakpoint
CREATE TRIGGER "series_rows_not_for_admins" AFTER INSERT ON "series_rows" REFERENCING NEW TABLE AS added
  FOR EACH STATEMENT EXECUTE FUNCTION private_rows_not_for_admins();
