CREATE TABLE "payslips" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"user_id" uuid DEFAULT app_user_id() NOT NULL,
	"pay_month" varchar(7) NOT NULL,
	"employer" text NOT NULL,
	"employer_hash" char(64) NOT NULL,
	"gross_cents" bigint NOT NULL,
	"net_before_tax_cents" bigint NOT NULL,
	"income_tax_cents" bigint NOT NULL,
	"net_paid_cents" bigint NOT NULL,
	"net_taxable_cents" bigint NOT NULL,
	"paid_on" date NOT NULL,
	"transaction_id" uuid,
	CONSTRAINT "payslips_id_owner_unique" UNIQUE("id","user_id"),
	CONSTRAINT "payslips_employer_month_unique" UNIQUE("user_id","employer_hash","pay_month"),
	CONSTRAINT "payslips_pay_month_format" CHECK ("payslips"."pay_month" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
	CONSTRAINT "payslips_gross_positive" CHECK ("payslips"."gross_cents" > 0),
	CONSTRAINT "payslips_amounts_not_negative" CHECK ("payslips"."net_before_tax_cents" >= 0 and "payslips"."income_tax_cents" >= 0 and "payslips"."net_paid_cents" >= 0 and "payslips"."net_taxable_cents" >= 0),
	CONSTRAINT "payslips_net_within_gross" CHECK ("payslips"."net_paid_cents" <= "payslips"."gross_cents" and "payslips"."net_before_tax_cents" <= "payslips"."gross_cents"),
	CONSTRAINT "payslips_tax_within_net" CHECK ("payslips"."income_tax_cents" <= "payslips"."net_before_tax_cents"),
	CONSTRAINT "payslips_paid_near_month" CHECK (case when "payslips"."pay_month" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$' then "payslips"."paid_on" >= make_date(left("payslips"."pay_month", 4)::int, right("payslips"."pay_month", 2)::int, 1) - 31 and "payslips"."paid_on" < make_date(left("payslips"."pay_month", 4)::int, right("payslips"."pay_month", 2)::int, 1) + interval '3 months' end)
);
--> statement-breakpoint
ALTER TABLE "payslips" ADD CONSTRAINT "payslips_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payslips" ADD CONSTRAINT "payslips_transaction_id_transactions_id_fk" FOREIGN KEY ("transaction_id") REFERENCES "public"."transactions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "payslips_transaction_unique" ON "payslips" USING btree ("user_id","transaction_id") WHERE "payslips"."transaction_id" is not null;--> statement-breakpoint
-- The employer is encrypted at rest (#569).
ALTER TABLE "payslips" ADD CONSTRAINT "payslips_employer_encrypted" CHECK ("employer" LIKE 'enc:v1:%');--> statement-breakpoint
-- A payslip links only to its owner's bank row; deleting the row unlinks.
ALTER TABLE "payslips" ADD CONSTRAINT "payslips_transaction_id_owner_fk" FOREIGN KEY ("transaction_id", "user_id") REFERENCES "transactions" ("id", "user_id") ON DELETE SET NULL ("transaction_id");--> statement-breakpoint
CREATE TRIGGER "payslips_set_updated_at" BEFORE UPDATE ON "payslips" FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
-- Only its owner reads or writes a payslip (ADR 0009); an admin holds none (#704).
ALTER TABLE "payslips" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "payslips" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "payslips_owner" ON "payslips" USING ("user_id" = (SELECT app_user_id())) WITH CHECK ("user_id" = (SELECT app_user_id()));--> statement-breakpoint
CREATE TRIGGER "payslips_not_for_admins" AFTER INSERT ON "payslips" REFERENCING NEW TABLE AS added
  FOR EACH STATEMENT EXECUTE FUNCTION private_rows_not_for_admins();--> statement-breakpoint
-- The linked bank row is the salary itself: money in of exactly the net paid.
CREATE FUNCTION payslips_link_is_the_pay() RETURNS trigger
  LANGUAGE plpgsql AS $$
  BEGIN
    IF NEW.transaction_id IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM transactions t
       WHERE t.id = NEW.transaction_id
         AND t.amount_cents > 0
         AND t.amount_cents = NEW.net_paid_cents
    ) THEN
      RAISE EXCEPTION 'a payslip links only to a bank row of its net paid'
        USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
  END
$$;--> statement-breakpoint
CREATE TRIGGER "payslips_link_is_the_pay" BEFORE INSERT OR UPDATE OF "transaction_id", "net_paid_cents" ON "payslips"
  FOR EACH ROW EXECUTE FUNCTION payslips_link_is_the_pay();--> statement-breakpoint
-- A bank row whose amount changes no longer pays its payslip: the link is cleared.
CREATE FUNCTION transactions_unlink_payslip() RETURNS trigger
  LANGUAGE plpgsql AS $$
  BEGIN
    UPDATE payslips SET transaction_id = NULL
     WHERE transaction_id = NEW.id AND net_paid_cents <> NEW.amount_cents;
    RETURN NULL;
  END
$$;--> statement-breakpoint
CREATE TRIGGER "transactions_unlink_payslip" AFTER UPDATE OF "amount_cents" ON "transactions"
  FOR EACH ROW WHEN (OLD.amount_cents IS DISTINCT FROM NEW.amount_cents)
  EXECUTE FUNCTION transactions_unlink_payslip();
