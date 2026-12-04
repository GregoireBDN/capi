-- « Noter ma journée » (#723): « seulement si je n'ai rien noté aujourd'hui »,
-- null = the kind's default (on). Existing rows keep null.
ALTER TABLE "notification_settings" ADD COLUMN "only_if_nothing_noted" boolean;--> statement-breakpoint
-- The option belongs to « Noter ma journée » only.
ALTER TABLE "notification_settings" ADD CONSTRAINT "notification_settings_only_if_nothing_noted_kind" CHECK ("notification_settings"."only_if_nothing_noted" is null or "notification_settings"."kind" = 'note_my_day');
