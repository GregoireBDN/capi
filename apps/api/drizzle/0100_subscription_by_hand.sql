-- #914: a subscription added by hand before its first charge, a credit left
-- with the provider, a plan change. New columns, empty on existing rows:
-- nothing to fix.
ALTER TABLE "recurring_items" ADD COLUMN "starts_on" date;--> statement-breakpoint
ALTER TABLE "recurring_items" ADD COLUMN "credit_cents" bigint;--> statement-breakpoint
ALTER TABLE "recurring_items" ADD COLUMN "awaiting_bank_row" boolean DEFAULT false NOT NULL;--> statement-breakpoint
-- #914: a credit is a positive amount, on a debit charged every period.
ALTER TABLE "recurring_items" ADD CONSTRAINT "recurring_items_credit_positive" CHECK ("recurring_items"."credit_cents" is null or ("recurring_items"."credit_cents" > 0 and "recurring_items"."direction" = 'debit' and "recurring_items"."term_months" is null));--> statement-breakpoint
-- #914: a plan's first charge belongs to an item charged every period.
ALTER TABLE "recurring_items" ADD CONSTRAINT "recurring_items_starts_on_not_prepaid" CHECK ("recurring_items"."starts_on" is null or "recurring_items"."term_months" is null);--> statement-breakpoint
-- #914: only a debit is added by hand.
ALTER TABLE "recurring_items" ADD CONSTRAINT "recurring_items_awaiting_only_debit" CHECK (not "recurring_items"."awaiting_bank_row" or "recurring_items"."direction" = 'debit');
