CREATE TABLE "payslip_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"user_id" uuid DEFAULT app_user_id() NOT NULL,
	"payslip_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"line_group" varchar(24) NOT NULL,
	"label" varchar(120) NOT NULL,
	"base_cents" bigint,
	"employee_rate" numeric(10, 4),
	"employee_cents" bigint,
	"employer_rate" numeric(10, 4),
	"employer_cents" bigint,
	CONSTRAINT "payslip_lines_position_unique" UNIQUE("user_id","payslip_id","position"),
	CONSTRAINT "payslip_lines_position_not_negative" CHECK ("payslip_lines"."position" >= 0),
	CONSTRAINT "payslip_lines_group_known" CHECK ("line_group" in ('pay', 'health', 'mutual', 'retirement', 'family', 'unemployment', 'csg', 'other_contributions', 'relief', 'meal_vouchers', 'adjustments')),
	CONSTRAINT "payslip_lines_label_not_blank" CHECK (btrim("payslip_lines"."label") <> ''),
	CONSTRAINT "payslip_lines_has_amount" CHECK ("payslip_lines"."employee_cents" is not null or "payslip_lines"."employer_cents" is not null),
	CONSTRAINT "payslip_lines_employer_negative_only_relief" CHECK ("payslip_lines"."employer_cents" is null or "payslip_lines"."employer_cents" >= 0 or "payslip_lines"."line_group" = 'relief'),
	CONSTRAINT "payslip_lines_rates_not_negative" CHECK (("payslip_lines"."employee_rate" is null or "payslip_lines"."employee_rate" >= 0) and ("payslip_lines"."employer_rate" is null or "payslip_lines"."employer_rate" >= 0))
);
--> statement-breakpoint
ALTER TABLE "payslips" ADD COLUMN "income_tax_rate" numeric(7, 4);--> statement-breakpoint
ALTER TABLE "payslips" ADD COLUMN "employer_charges_cents" bigint;--> statement-breakpoint
ALTER TABLE "payslips" ADD COLUMN "employer_cost_cents" bigint;--> statement-breakpoint
ALTER TABLE "payslip_lines" ADD CONSTRAINT "payslip_lines_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payslip_lines" ADD CONSTRAINT "payslip_lines_payslip_owner_fk" FOREIGN KEY ("payslip_id","user_id") REFERENCES "public"."payslips"("id","user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
-- A withholding rate is a percentage.
ALTER TABLE "payslips" ADD CONSTRAINT "payslips_income_tax_rate_percent" CHECK ("payslips"."income_tax_rate" is null or ("payslips"."income_tax_rate" >= 0 and "payslips"."income_tax_rate" <= 100));--> statement-breakpoint
-- What the employer pays in all is at least the gross.
ALTER TABLE "payslips" ADD CONSTRAINT "payslips_employer_cost_covers_gross" CHECK ("payslips"."employer_cost_cents" is null or "payslips"."employer_cost_cents" >= "payslips"."gross_cents");--> statement-breakpoint
CREATE TRIGGER "payslip_lines_set_updated_at" BEFORE UPDATE ON "payslip_lines" FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
-- Only its owner reads or writes a payslip's lines (ADR 0009); an admin holds none (#704).
ALTER TABLE "payslip_lines" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "payslip_lines" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "payslip_lines_owner" ON "payslip_lines" USING ("user_id" = (SELECT app_user_id())) WITH CHECK ("user_id" = (SELECT app_user_id()));--> statement-breakpoint
CREATE TRIGGER "payslip_lines_not_for_admins" AFTER INSERT ON "payslip_lines" REFERENCING NEW TABLE AS added
  FOR EACH STATEMENT EXECUTE FUNCTION private_rows_not_for_admins();
