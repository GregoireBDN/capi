-- A contact's share of a shared charge paid before the charge is booked
-- (#1038, « réglé d'avance »): the transfer is linked to the expected
-- occurrence, then becomes the charge's repayment once it is booked. New
-- table only; the view counts these links like repayments. No existing row
-- changes.
--> statement-breakpoint
CREATE TABLE "receivable_advances" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"user_id" uuid DEFAULT app_user_id() NOT NULL,
	"contact_id" uuid NOT NULL,
	"recurring_item_id" uuid NOT NULL,
	"due_month" date NOT NULL,
	"transaction_id" uuid,
	"split_id" uuid,
	"amount_cents" bigint NOT NULL,
	"paid_on" date NOT NULL,
	CONSTRAINT "receivable_advances_amount_positive" CHECK ("receivable_advances"."amount_cents" > 0),
	CONSTRAINT "receivable_advances_due_month_first_day" CHECK (extract(day from "receivable_advances"."due_month") = 1),
	CONSTRAINT "receivable_advances_split_needs_transaction" CHECK ("receivable_advances"."split_id" is null or "receivable_advances"."transaction_id" is not null)
);
--> statement-breakpoint
DROP VIEW "public"."transaction_lines";--> statement-breakpoint
ALTER TABLE "receivable_advances" ADD CONSTRAINT "receivable_advances_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "receivable_advances" ADD CONSTRAINT "receivable_advances_contact_id_contacts_id_fk" FOREIGN KEY ("contact_id") REFERENCES "public"."contacts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "receivable_advances" ADD CONSTRAINT "receivable_advances_recurring_item_id_recurring_items_id_fk" FOREIGN KEY ("recurring_item_id") REFERENCES "public"."recurring_items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "receivable_advances" ADD CONSTRAINT "receivable_advances_transaction_id_transactions_id_fk" FOREIGN KEY ("transaction_id") REFERENCES "public"."transactions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "receivable_advances" ADD CONSTRAINT "receivable_advances_split_id_transaction_splits_id_fk" FOREIGN KEY ("split_id") REFERENCES "public"."transaction_splits"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "receivable_advances_recurring_item_id_due_month_index" ON "receivable_advances" USING btree ("recurring_item_id","due_month");--> statement-breakpoint
CREATE INDEX "receivable_advances_transaction_id_index" ON "receivable_advances" USING btree ("transaction_id");--> statement-breakpoint
CREATE INDEX "receivable_advances_contact_id_index" ON "receivable_advances" USING btree ("contact_id");--> statement-breakpoint
CREATE VIEW "public"."transaction_lines" AS (select t.id, s.id as split_id, t.account_id, t.import_id, t.booking_date, ((case when s.id is null then t.amount_cents else s.amount_cents end) + coalesce(ra.adjust_cents, 0) - (case when t.account_id is null then 0 else coalesce(ra.income_shares_cents, 0) end) + (case when (case when s.id is null then t.amount_cents else s.amount_cents end) < 0 then 1 else -1 end) * coalesce(pa.settled_cents, 0))::bigint as amount_cents, case when s.id is null then t.amount_cents else s.amount_cents end as gross_amount_cents, t.raw_label, t.merchant, coalesce(lc.kind, t.kind) as kind, coalesce(s.category_id, t.category_id) as category_id, t.needs_review, (t.is_one_off or t.prepaid_item_id is not null) as is_one_off, t.manual, t.prepaid_item_id, t.paid_by_contact_id from transactions t left join transaction_splits s on s.transaction_id = t.id left join categories lc on lc.id = coalesce(s.category_id, t.category_id) left join (select r.transaction_id, r.split_id, sum(case when r.direction = 'owed_to_me' then r.amount_cents - r.forgiven_cents else r.forgiven_cents end) as adjust_cents, sum(case when r.direction = 'i_owe' then r.amount_cents else 0 end) as income_shares_cents from receivables r group by r.transaction_id, r.split_id) ra on ra.transaction_id = t.id and coalesce(ra.split_id, '00000000-0000-0000-0000-000000000000'::uuid) = coalesce(s.id, '00000000-0000-0000-0000-000000000000'::uuid) left join (select transaction_id, split_id, sum(amount_cents) as settled_cents from (select transaction_id, split_id, amount_cents from receivable_payments where transaction_id is not null union all select transaction_id, split_id, amount_cents from receivable_advances where transaction_id is not null) linked group by transaction_id, split_id) pa on pa.transaction_id = t.id and coalesce(pa.split_id, '00000000-0000-0000-0000-000000000000'::uuid) = coalesce(s.id, '00000000-0000-0000-0000-000000000000'::uuid));--> statement-breakpoint
ALTER VIEW "transaction_lines" SET (security_invoker = true);--> statement-breakpoint
-- Composite keys (ADR 0009): an advance names a contact, an item, a transfer
-- and a split of its own owner.
ALTER TABLE "receivable_advances" ADD CONSTRAINT "receivable_advances_contact_id_owner_fk" FOREIGN KEY ("contact_id", "user_id") REFERENCES "contacts" ("id", "user_id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "receivable_advances" ADD CONSTRAINT "receivable_advances_recurring_item_id_owner_fk" FOREIGN KEY ("recurring_item_id", "user_id") REFERENCES "recurring_items" ("id", "user_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "receivable_advances" ADD CONSTRAINT "receivable_advances_transaction_id_owner_fk" FOREIGN KEY ("transaction_id", "user_id") REFERENCES "transactions" ("id", "user_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "receivable_advances" ADD CONSTRAINT "receivable_advances_split_id_owner_fk" FOREIGN KEY ("split_id", "user_id") REFERENCES "transaction_splits" ("id", "user_id") ON DELETE CASCADE;--> statement-breakpoint
CREATE TRIGGER "receivable_advances_set_updated_at" BEFORE UPDATE ON "receivable_advances" FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
-- Private rows (ADR 0009): each user reads and writes only their own.
ALTER TABLE "receivable_advances" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "receivable_advances" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "receivable_advances_owner" ON "receivable_advances" USING ("user_id" = (SELECT app_user_id())) WITH CHECK ("user_id" = (SELECT app_user_id()));--> statement-breakpoint
CREATE TRIGGER "receivable_advances_not_for_admins" AFTER INSERT ON "receivable_advances" REFERENCING NEW TABLE AS added
  FOR EACH STATEMENT EXECUTE FUNCTION private_rows_not_for_admins();--> statement-breakpoint
-- An advance is money in on one of the owner's accounts, paid ahead for a
-- debit shared with that very contact.
CREATE FUNCTION "receivable_advances_fit"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."transaction_id" IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM "transactions" t
    WHERE t."id" = NEW."transaction_id" AND t."account_id" IS NOT NULL
      AND t."amount_cents" > 0
  ) THEN
    RAISE EXCEPTION 'an advance is money in on an account' USING ERRCODE = 'check_violation';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM "recurring_items" r
    WHERE r."id" = NEW."recurring_item_id" AND r."direction" = 'debit'
      AND r."share_contact_id" = NEW."contact_id"
  ) THEN
    RAISE EXCEPTION 'an advance pays a debit shared with its contact' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NULL;
END $$;--> statement-breakpoint
CREATE CONSTRAINT TRIGGER "receivable_advances_fit"
AFTER INSERT OR UPDATE ON "receivable_advances"
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION "receivable_advances_fit"();--> statement-breakpoint
-- A transfer never carries more than itself: its repayments and advances
-- together stay within its amount.
CREATE FUNCTION "receivable_advances_within_transfer"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."transaction_id" IS NOT NULL AND (
    SELECT coalesce(sum(a."amount_cents"), 0) FROM "receivable_advances" a WHERE a."transaction_id" = NEW."transaction_id"
  ) + (
    SELECT coalesce(sum(p."amount_cents"), 0) FROM "receivable_payments" p WHERE p."transaction_id" = NEW."transaction_id"
  ) > (SELECT abs(t."amount_cents") FROM "transactions" t WHERE t."id" = NEW."transaction_id") THEN
    RAISE EXCEPTION 'an advance goes past its transfer' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NULL;
END $$;--> statement-breakpoint
CREATE CONSTRAINT TRIGGER "receivable_advances_within_transfer"
AFTER INSERT OR UPDATE ON "receivable_advances"
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION "receivable_advances_within_transfer"();
