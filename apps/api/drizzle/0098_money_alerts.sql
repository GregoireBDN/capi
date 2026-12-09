-- #725: budget, balance and subscription notifications. Each kind's options
-- (threshold, delay, categories or accounts) and what each alert already
-- told (one row per subject while its condition holds), private like every
-- other notification setting. No existing row changes: the new columns are
-- null (the defaults) and the new tables start empty.
--> statement-breakpoint
CREATE TABLE "notification_alerts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"user_id" uuid DEFAULT app_user_id() NOT NULL,
	"kind" text NOT NULL,
	"subject" text NOT NULL,
	CONSTRAINT "notification_alerts_subject_unique" UNIQUE("user_id","kind","subject"),
	CONSTRAINT "notification_alerts_kind_format" CHECK ("notification_alerts"."kind" ~ '^[a-z][a-z0-9_]{0,39}$'),
	CONSTRAINT "notification_alerts_subject_format" CHECK ("notification_alerts"."subject" ~ '^[0-9a-f:-]{1,80}$')
);
--> statement-breakpoint
CREATE TABLE "notification_scopes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"user_id" uuid DEFAULT app_user_id() NOT NULL,
	"kind" text NOT NULL,
	"category_id" uuid,
	"account_id" uuid,
	CONSTRAINT "notification_scopes_category_unique" UNIQUE("user_id","kind","category_id"),
	CONSTRAINT "notification_scopes_account_unique" UNIQUE("user_id","kind","account_id"),
	CONSTRAINT "notification_scopes_one_target" CHECK (num_nonnulls("notification_scopes"."category_id", "notification_scopes"."account_id") = 1),
	CONSTRAINT "notification_scopes_kind" CHECK (("notification_scopes"."category_id" is null or "notification_scopes"."kind" = 'budget_almost_reached') and ("notification_scopes"."account_id" is null or "notification_scopes"."kind" = 'month_end_below_threshold'))
);
--> statement-breakpoint
ALTER TABLE "notification_settings" ADD COLUMN "threshold_percent" smallint;--> statement-breakpoint
ALTER TABLE "notification_settings" ADD COLUMN "threshold_cents" bigint;--> statement-breakpoint
ALTER TABLE "notification_settings" ADD COLUMN "delay_days" smallint;--> statement-breakpoint
ALTER TABLE "notification_alerts" ADD CONSTRAINT "notification_alerts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_scopes" ADD CONSTRAINT "notification_scopes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_scopes" ADD CONSTRAINT "notification_scopes_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_scopes" ADD CONSTRAINT "notification_scopes_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "notification_scopes_category_id_index" ON "notification_scopes" USING btree ("category_id");--> statement-breakpoint
CREATE INDEX "notification_scopes_account_id_index" ON "notification_scopes" USING btree ("account_id");--> statement-breakpoint
ALTER TABLE "notification_settings" ADD CONSTRAINT "notification_settings_threshold_percent" CHECK ("notification_settings"."threshold_percent" is null or ("notification_settings"."kind" = 'budget_almost_reached' and "notification_settings"."threshold_percent" between 50 and 99));--> statement-breakpoint
ALTER TABLE "notification_settings" ADD CONSTRAINT "notification_settings_threshold_cents" CHECK ("notification_settings"."threshold_cents" is null or ("notification_settings"."kind" = 'month_end_below_threshold' and abs("notification_settings"."threshold_cents") <= 100000000000));--> statement-breakpoint
ALTER TABLE "notification_settings" ADD CONSTRAINT "notification_settings_delay_days" CHECK ("notification_settings"."delay_days" is null or ("notification_settings"."kind" in ('envelope_due', 'expected_not_arrived') and "notification_settings"."delay_days" between 1 and 60));--> statement-breakpoint
-- #725: a scope row never points at another user's category or account.
ALTER TABLE "notification_scopes" ADD CONSTRAINT "notification_scopes_category_id_owner_fk" FOREIGN KEY ("category_id", "user_id") REFERENCES "categories" ("id", "user_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "notification_scopes" ADD CONSTRAINT "notification_scopes_account_id_owner_fk" FOREIGN KEY ("account_id", "user_id") REFERENCES "accounts" ("id", "user_id") ON DELETE CASCADE;--> statement-breakpoint
CREATE TRIGGER "notification_scopes_set_updated_at" BEFORE UPDATE ON "notification_scopes" FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
CREATE TRIGGER "notification_alerts_set_updated_at" BEFORE UPDATE ON "notification_alerts" FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
-- Private rows (ADR 0009): each user reads and writes only their own.
ALTER TABLE "notification_scopes" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "notification_scopes" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "notification_scopes_owner" ON "notification_scopes" USING ("user_id" = (SELECT app_user_id())) WITH CHECK ("user_id" = (SELECT app_user_id()));--> statement-breakpoint
CREATE TRIGGER "notification_scopes_not_for_admins" AFTER INSERT ON "notification_scopes" REFERENCING NEW TABLE AS added
  FOR EACH STATEMENT EXECUTE FUNCTION private_rows_not_for_admins();--> statement-breakpoint
ALTER TABLE "notification_alerts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "notification_alerts" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "notification_alerts_owner" ON "notification_alerts" USING ("user_id" = (SELECT app_user_id())) WITH CHECK ("user_id" = (SELECT app_user_id()));--> statement-breakpoint
CREATE TRIGGER "notification_alerts_not_for_admins" AFTER INSERT ON "notification_alerts" REFERENCING NEW TABLE AS added
  FOR EACH STATEMENT EXECUTE FUNCTION private_rows_not_for_admins();
