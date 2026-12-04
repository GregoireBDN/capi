CREATE TYPE "public"."notification_channel" AS ENUM('push', 'email', 'both');--> statement-breakpoint
CREATE TABLE "notification_preferences" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"user_id" uuid DEFAULT app_user_id() NOT NULL,
	"quiet_hours_enabled" boolean DEFAULT true NOT NULL,
	"quiet_start_minute" smallint DEFAULT 1320 NOT NULL,
	"quiet_end_minute" smallint DEFAULT 480 NOT NULL,
	"digest_enabled" boolean DEFAULT false NOT NULL,
	"digest_minute" smallint DEFAULT 1140 NOT NULL,
	CONSTRAINT "notification_preferences_user_unique" UNIQUE("user_id"),
	CONSTRAINT "notification_preferences_minutes" CHECK ("notification_preferences"."quiet_start_minute" between 0 and 1439 and "notification_preferences"."quiet_end_minute" between 0 and 1439 and "notification_preferences"."digest_minute" between 0 and 1439),
	CONSTRAINT "notification_preferences_quiet_not_empty" CHECK ("notification_preferences"."quiet_start_minute" <> "notification_preferences"."quiet_end_minute")
);
--> statement-breakpoint
CREATE TABLE "notification_queue" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"user_id" uuid DEFAULT app_user_id() NOT NULL,
	"kind" text NOT NULL,
	"title" text NOT NULL,
	"body" text,
	"url" text NOT NULL,
	"channel" "notification_channel" NOT NULL,
	"digest" boolean NOT NULL,
	"deliver_after" timestamp with time zone NOT NULL,
	CONSTRAINT "notification_queue_kind_format" CHECK ("notification_queue"."kind" ~ '^[a-z][a-z0-9_]{0,39}$'),
	CONSTRAINT "notification_queue_text_length" CHECK (char_length("notification_queue"."title") between 1 and 80 and ("notification_queue"."body" is null or char_length("notification_queue"."body") between 1 and 160)),
	CONSTRAINT "notification_queue_text_has_no_amount" CHECK ("notification_queue"."title" !~ '€|[0-9][.,][0-9]{2}|[0-9]{5}' and ("notification_queue"."body" is null or "notification_queue"."body" !~ '€|[0-9][.,][0-9]{2}|[0-9]{5}')),
	CONSTRAINT "notification_queue_url_is_app_path" CHECK ("notification_queue"."url" ~ '^/([^/\\]|$)' and char_length("notification_queue"."url") <= 200)
);
--> statement-breakpoint
CREATE TABLE "notification_settings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"user_id" uuid DEFAULT app_user_id() NOT NULL,
	"kind" text NOT NULL,
	"enabled" boolean NOT NULL,
	"channel" "notification_channel" NOT NULL,
	"remind_at_minute" smallint,
	"remind_days" smallint,
	"last_reminded_on" date,
	CONSTRAINT "notification_settings_kind_unique" UNIQUE("user_id","kind"),
	CONSTRAINT "notification_settings_kind_format" CHECK ("notification_settings"."kind" ~ '^[a-z][a-z0-9_]{0,39}$'),
	CONSTRAINT "notification_settings_reminder_complete" CHECK (("notification_settings"."remind_at_minute" is null) = ("notification_settings"."remind_days" is null)),
	CONSTRAINT "notification_settings_reminder_values" CHECK (("notification_settings"."remind_at_minute" is null or "notification_settings"."remind_at_minute" between 0 and 1439) and ("notification_settings"."remind_days" is null or "notification_settings"."remind_days" between 1 and 127))
);
--> statement-breakpoint
CREATE TABLE "push_subscriptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"user_id" uuid DEFAULT app_user_id() NOT NULL,
	"endpoint" text NOT NULL,
	"p256dh" text NOT NULL,
	"auth" text NOT NULL,
	"device_name" text NOT NULL,
	"last_used_at" timestamp with time zone,
	CONSTRAINT "push_subscriptions_endpoint_unique" UNIQUE("user_id","endpoint"),
	CONSTRAINT "push_subscriptions_endpoint_https" CHECK ("push_subscriptions"."endpoint" ~ '^https://' and char_length("push_subscriptions"."endpoint") <= 2048),
	CONSTRAINT "push_subscriptions_keys_base64url" CHECK ("push_subscriptions"."p256dh" ~ '^[A-Za-z0-9_-]{40,200}={0,2}$' and "push_subscriptions"."auth" ~ '^[A-Za-z0-9_-]{16,64}={0,2}$'),
	CONSTRAINT "push_subscriptions_device_name_length" CHECK (char_length("push_subscriptions"."device_name") between 1 and 60)
);
--> statement-breakpoint
CREATE TABLE "web_push_keys" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"singleton" boolean DEFAULT true NOT NULL,
	"public_key" text NOT NULL,
	"private_key" text NOT NULL,
	CONSTRAINT "web_push_keys_singleton_unique" UNIQUE("singleton"),
	CONSTRAINT "web_push_keys_singleton" CHECK ("web_push_keys"."singleton"),
	CONSTRAINT "web_push_keys_base64url" CHECK ("web_push_keys"."public_key" ~ '^[A-Za-z0-9_-]{80,100}$' and "web_push_keys"."private_key" ~ '^[A-Za-z0-9_-]{40,50}$')
);
--> statement-breakpoint
ALTER TABLE "notification_preferences" ADD CONSTRAINT "notification_preferences_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_queue" ADD CONSTRAINT "notification_queue_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_settings" ADD CONSTRAINT "notification_settings_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "push_subscriptions" ADD CONSTRAINT "push_subscriptions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "notification_queue_user_id_deliver_after_index" ON "notification_queue" USING btree ("user_id","deliver_after");--> statement-breakpoint
CREATE TRIGGER "notification_preferences_set_updated_at" BEFORE UPDATE ON "notification_preferences" FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
CREATE TRIGGER "notification_queue_set_updated_at" BEFORE UPDATE ON "notification_queue" FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
CREATE TRIGGER "notification_settings_set_updated_at" BEFORE UPDATE ON "notification_settings" FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
CREATE TRIGGER "push_subscriptions_set_updated_at" BEFORE UPDATE ON "push_subscriptions" FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
CREATE TRIGGER "web_push_keys_set_updated_at" BEFORE UPDATE ON "web_push_keys" FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
-- #721: each user sees and writes only their own devices, choices and
-- waiting notifications (ADR 0009).
ALTER TABLE "notification_preferences" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "notification_preferences" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "notification_preferences_owner" ON "notification_preferences" USING ("user_id" = (SELECT app_user_id())) WITH CHECK ("user_id" = (SELECT app_user_id()));--> statement-breakpoint
ALTER TABLE "notification_queue" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "notification_queue" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "notification_queue_owner" ON "notification_queue" USING ("user_id" = (SELECT app_user_id())) WITH CHECK ("user_id" = (SELECT app_user_id()));--> statement-breakpoint
ALTER TABLE "notification_settings" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "notification_settings" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "notification_settings_owner" ON "notification_settings" USING ("user_id" = (SELECT app_user_id())) WITH CHECK ("user_id" = (SELECT app_user_id()));--> statement-breakpoint
ALTER TABLE "push_subscriptions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "push_subscriptions" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "push_subscriptions_owner" ON "push_subscriptions" USING ("user_id" = (SELECT app_user_id())) WITH CHECK ("user_id" = (SELECT app_user_id()));
