-- Reminders from « À faire » (#724): each kind's own option, and what the last
-- reminder was about. Existing rows keep null (the kind's defaults).
ALTER TABLE "notification_settings" ADD COLUMN "remind_day_of_month" smallint;--> statement-breakpoint
ALTER TABLE "notification_settings" ADD COLUMN "stale_after_days" smallint;--> statement-breakpoint
ALTER TABLE "notification_settings" ADD COLUMN "min_count" smallint;--> statement-breakpoint
ALTER TABLE "notification_settings" ADD COLUMN "last_occurrence" text;--> statement-breakpoint
-- A monthly reminder's day exists in every month.
ALTER TABLE "notification_settings" ADD CONSTRAINT "notification_settings_day_of_month" CHECK ("notification_settings"."remind_day_of_month" is null or ("notification_settings"."kind" in ('close_month', 'investment_values') and "notification_settings"."remind_day_of_month" between 1 and 28));--> statement-breakpoint
-- « Relevé à importer »: never sooner than « À faire » (7 days).
ALTER TABLE "notification_settings" ADD CONSTRAINT "notification_settings_stale_after_days" CHECK ("notification_settings"."stale_after_days" is null or ("notification_settings"."kind" = 'statement_to_import' and "notification_settings"."stale_after_days" between 7 and 60));--> statement-breakpoint
-- « Opérations à revoir »: its threshold.
ALTER TABLE "notification_settings" ADD CONSTRAINT "notification_settings_min_count" CHECK ("notification_settings"."min_count" is null or ("notification_settings"."kind" = 'to_review' and "notification_settings"."min_count" between 1 and 99));--> statement-breakpoint
-- A month, a date or a count: short, never empty.
ALTER TABLE "notification_settings" ADD CONSTRAINT "notification_settings_last_occurrence" CHECK ("notification_settings"."last_occurrence" is null or length("notification_settings"."last_occurrence") between 1 and 40);