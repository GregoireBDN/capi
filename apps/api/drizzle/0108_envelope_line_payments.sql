-- An expense paid for an estimate line (the refuges' deposit): the line and
-- the envelope show it as paid, even when the envelope held nothing on that
-- account. New table only: no existing row changes.
--> statement-breakpoint
CREATE TABLE "envelope_line_payments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"user_id" uuid DEFAULT app_user_id() NOT NULL,
	"line_id" uuid NOT NULL,
	"transaction_id" uuid NOT NULL,
	CONSTRAINT "envelope_line_payments_one_line" UNIQUE("user_id","transaction_id")
);
--> statement-breakpoint
ALTER TABLE "envelope_line_payments" ADD CONSTRAINT "envelope_line_payments_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "envelope_line_payments" ADD CONSTRAINT "envelope_line_payments_line_id_envelope_budget_lines_id_fk" FOREIGN KEY ("line_id") REFERENCES "public"."envelope_budget_lines"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "envelope_line_payments" ADD CONSTRAINT "envelope_line_payments_transaction_id_transactions_id_fk" FOREIGN KEY ("transaction_id") REFERENCES "public"."transactions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "envelope_line_payments_line_id_index" ON "envelope_line_payments" USING btree ("line_id");--> statement-breakpoint
CREATE INDEX "envelope_line_payments_transaction_id_index" ON "envelope_line_payments" USING btree ("transaction_id");--> statement-breakpoint
-- Composite keys (ADR 0009): a link names a line and an expense of its own owner.
ALTER TABLE "envelope_budget_lines" ADD CONSTRAINT "envelope_budget_lines_id_owner_unique" UNIQUE ("id", "user_id");--> statement-breakpoint
ALTER TABLE "envelope_line_payments" ADD CONSTRAINT "envelope_line_payments_line_id_owner_fk" FOREIGN KEY ("line_id", "user_id") REFERENCES "envelope_budget_lines" ("id", "user_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "envelope_line_payments" ADD CONSTRAINT "envelope_line_payments_transaction_id_owner_fk" FOREIGN KEY ("transaction_id", "user_id") REFERENCES "transactions" ("id", "user_id") ON DELETE CASCADE;--> statement-breakpoint
CREATE TRIGGER "envelope_line_payments_set_updated_at" BEFORE UPDATE ON "envelope_line_payments" FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
-- Private rows (ADR 0009): each user reads and writes only their own.
ALTER TABLE "envelope_line_payments" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "envelope_line_payments" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "envelope_line_payments_owner" ON "envelope_line_payments" USING ("user_id" = (SELECT app_user_id())) WITH CHECK ("user_id" = (SELECT app_user_id()));--> statement-breakpoint
CREATE TRIGGER "envelope_line_payments_not_for_admins" AFTER INSERT ON "envelope_line_payments" REFERENCING NEW TABLE AS added
  FOR EACH STATEMENT EXECUTE FUNCTION private_rows_not_for_admins();--> statement-breakpoint
-- Only an expense pays for an estimate line.
CREATE FUNCTION "envelope_line_payments_expense_only"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM "transactions" WHERE "id" = NEW."transaction_id" AND "kind" = 'expense') THEN
    RAISE EXCEPTION 'only an expense pays for an estimate line' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NULL;
END $$;--> statement-breakpoint
CREATE TRIGGER "envelope_line_payments_expense_only"
AFTER INSERT OR UPDATE OF "transaction_id" ON "envelope_line_payments"
FOR EACH ROW EXECUTE FUNCTION "envelope_line_payments_expense_only"();--> statement-breakpoint
-- Whatever path makes an expense something else, its line link goes in the
-- same statement (#367).
CREATE FUNCTION "transactions_clear_line_payments"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM "envelope_line_payments" WHERE "transaction_id" = NEW."id";
  RETURN NULL;
END $$;--> statement-breakpoint
CREATE TRIGGER "transactions_clear_line_payments"
AFTER UPDATE OF "kind" ON "transactions"
FOR EACH ROW WHEN (NEW."kind" <> 'expense')
EXECUTE FUNCTION "transactions_clear_line_payments"();
