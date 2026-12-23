-- #1374 the transfers « À faire » last listed as repayments to link: their
-- ids only, kept by a request of the user that holds their key, so that the
-- reminder's job counts them without reading a label (#749). A new private
-- table: no existing rows.
CREATE TABLE "repayments_to_link" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"user_id" uuid DEFAULT app_user_id() NOT NULL,
	"transaction_id" uuid NOT NULL,
	CONSTRAINT "repayments_to_link_once" UNIQUE("user_id","transaction_id")
);
--> statement-breakpoint
ALTER TABLE "repayments_to_link" ADD CONSTRAINT "repayments_to_link_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "repayments_to_link" ADD CONSTRAINT "repayments_to_link_transaction_id_transactions_id_fk" FOREIGN KEY ("transaction_id") REFERENCES "public"."transactions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
-- Composite key (ADR 0009): a kept transfer is a transaction of its own owner.
ALTER TABLE "repayments_to_link" ADD CONSTRAINT "repayments_to_link_transaction_id_owner_fk" FOREIGN KEY ("transaction_id", "user_id") REFERENCES "transactions" ("id", "user_id") ON DELETE CASCADE;--> statement-breakpoint
CREATE TRIGGER "repayments_to_link_set_updated_at" BEFORE UPDATE ON "repayments_to_link" FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
-- Private rows (ADR 0009): each user reads and writes only their own.
ALTER TABLE "repayments_to_link" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "repayments_to_link" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "repayments_to_link_owner" ON "repayments_to_link" USING ("user_id" = (SELECT app_user_id())) WITH CHECK ("user_id" = (SELECT app_user_id()));--> statement-breakpoint
CREATE TRIGGER "repayments_to_link_not_for_admins" AFTER INSERT ON "repayments_to_link" REFERENCING NEW TABLE AS added
  FOR EACH STATEMENT EXECUTE FUNCTION private_rows_not_for_admins();
