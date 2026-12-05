ALTER TABLE "recurring_items" ADD COLUMN "is_subscription" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "recurring_items" ADD COLUMN "amount_cents" bigint;--> statement-breakpoint
-- Existing rows (#767): a debit filed under the `subscriptions` category was
-- shown in « Abonnements »; it stays there, now as a fixed cost (the rule
-- below), so the section no longer depends on the category.
UPDATE "recurring_items" AS r SET "is_subscription" = true, "is_fixed_cost" = true
  FROM "categories" AS c
  WHERE c."id" = r."category_id" AND c."slug" = 'subscriptions' AND r."direction" = 'debit';--> statement-breakpoint
-- A subscription is a fixed cost.
ALTER TABLE "recurring_items" ADD CONSTRAINT "recurring_items_subscription_is_fixed_cost" CHECK (not "recurring_items"."is_subscription" or "recurring_items"."is_fixed_cost");--> statement-breakpoint
-- The owner's amount is a positive price per charge.
ALTER TABLE "recurring_items" ADD CONSTRAINT "recurring_items_amount_positive" CHECK ("recurring_items"."amount_cents" is null or "recurring_items"."amount_cents" > 0);--> statement-breakpoint
-- A prepaid item's price is its payment: no amount of the owner's.
ALTER TABLE "recurring_items" ADD CONSTRAINT "recurring_items_amount_not_prepaid" CHECK ("recurring_items"."amount_cents" is null or "recurring_items"."term_months" is null);