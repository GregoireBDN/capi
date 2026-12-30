-- #1781 the ways of the phone that already noted a payment: one row the
-- first time Capi receives one by Apple Pay, by Siri, from a screenshot or
-- from a photo. A captured line is deleted when its bank row replaces it, so
-- Réglages › Saisie automatique ticks a way from these rows. A new private
-- table: nothing of a payment in it, one row per user and way (the unique
-- key starts with user_id, ADR 0009).
CREATE TABLE "capture_ways" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"user_id" uuid DEFAULT app_user_id() NOT NULL,
	"source" "capture_source" NOT NULL,
	CONSTRAINT "capture_ways_user_id_source_unique" UNIQUE("user_id","source"),
	CONSTRAINT "capture_ways_phone_source" CHECK ("capture_ways"."source" IN ('apple_pay', 'dictation', 'screenshot', 'photo'))
);
--> statement-breakpoint
ALTER TABLE "capture_ways" ADD CONSTRAINT "capture_ways_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
-- Existing rows: the ways still told by a captured line waiting or filed,
-- and Apple Pay for whoever placed a card (only its shortcut names cards).
INSERT INTO "capture_ways" ("user_id", "source")
  SELECT DISTINCT "user_id", "capture_source" FROM "transactions"
    WHERE "capture_source" IN ('apple_pay', 'dictation', 'screenshot', 'photo')
  UNION
  SELECT DISTINCT "user_id", 'apple_pay'::capture_source FROM "capture_cards";--> statement-breakpoint
CREATE TRIGGER "capture_ways_set_updated_at" BEFORE UPDATE ON "capture_ways" FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
-- Private rows (ADR 0009): each user reads and writes only their own.
ALTER TABLE "capture_ways" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "capture_ways" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "capture_ways_owner" ON "capture_ways" USING ("user_id" = (SELECT app_user_id())) WITH CHECK ("user_id" = (SELECT app_user_id()));--> statement-breakpoint
CREATE TRIGGER "capture_ways_not_for_admins" AFTER INSERT ON "capture_ways" REFERENCING NEW TABLE AS added
  FOR EACH STATEMENT EXECUTE FUNCTION private_rows_not_for_admins();
