-- #1645 a notification switched off with its whole subject comes back with
-- it. Every existing choice was made one by one: none is paused.
ALTER TABLE "notification_settings" ADD COLUMN "paused" boolean DEFAULT false NOT NULL;--> statement-breakpoint
-- Paused means off for now: never paused and on at once.
ALTER TABLE "notification_settings" ADD CONSTRAINT "notification_settings_paused_is_off" CHECK (not ("notification_settings"."paused" and "notification_settings"."enabled"));