-- #1501 the phones the installed app runs on: the token Apple's push service
-- gave the app, so that a notification reaches it without the browser. A new
-- private table: no existing rows. The text a notification may carry is
-- still checked where every channel reads it, on `notification_queue`
-- (`notification_queue_text_has_no_amount`): this table holds no text of one.
CREATE TABLE "native_devices" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"user_id" uuid DEFAULT app_user_id() NOT NULL,
	"token" text NOT NULL,
	"model" text NOT NULL,
	"environment" text NOT NULL,
	"device_name" text NOT NULL,
	"last_used_at" timestamp with time zone,
	-- One row per phone and user: registering again renews it.
	CONSTRAINT "native_devices_token_unique" UNIQUE("user_id","token"),
	-- A device token is hexadecimal: nothing else is ever put in Apple's URL.
	CONSTRAINT "native_devices_token_hex" CHECK ("native_devices"."token" ~ '^[0-9a-f]{64,200}$'),
	-- The Apple devices the app runs on; which of Apple's two push services.
	CONSTRAINT "native_devices_model" CHECK ("native_devices"."model" in ('iphone', 'ipad')),
	CONSTRAINT "native_devices_environment" CHECK ("native_devices"."environment" in ('production', 'sandbox')),
	CONSTRAINT "native_devices_device_name_length" CHECK (char_length("native_devices"."device_name") between 1 and 60)
);
--> statement-breakpoint
ALTER TABLE "native_devices" ADD CONSTRAINT "native_devices_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE TRIGGER "native_devices_set_updated_at" BEFORE UPDATE ON "native_devices" FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
-- Private rows (ADR 0009): each user reads and writes only their own.
ALTER TABLE "native_devices" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "native_devices" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "native_devices_owner" ON "native_devices" USING ("user_id" = (SELECT app_user_id())) WITH CHECK ("user_id" = (SELECT app_user_id()));--> statement-breakpoint
CREATE TRIGGER "native_devices_not_for_admins" AFTER INSERT ON "native_devices" REFERENCING NEW TABLE AS added
  FOR EACH STATEMENT EXECUTE FUNCTION private_rows_not_for_admins();
