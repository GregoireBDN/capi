-- What a subscription is (#1226): Abonnements groups its subscriptions by it.
-- Null (every existing row) is automatic: the web app guesses it from the name.
ALTER TABLE "recurring_items" ADD COLUMN "subscription_kind" text;--> statement-breakpoint
ALTER TABLE "recurring_items" ADD CONSTRAINT "recurring_items_subscription_kind_known" CHECK ("recurring_items"."subscription_kind" is null or "recurring_items"."subscription_kind" in ('entertainment', 'music', 'productivity', 'cloud', 'sport', 'press', 'other'));