-- #1580 the account's own photo: one small square JPEG per user, as base64
-- under the user's key. A new private table: no existing rows.
CREATE TABLE "user_photos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"user_id" uuid DEFAULT app_user_id() NOT NULL,
	"image" text NOT NULL,
	CONSTRAINT "user_photos_one_per_user" UNIQUE("user_id")
);
--> statement-breakpoint
ALTER TABLE "user_photos" ADD CONSTRAINT "user_photos_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
-- A photo is a JPEG in base64 of at most 48 KiB (65 536 characters): checked
-- here while clear, by the API once under the user's key (#746).
ALTER TABLE "user_photos" ADD CONSTRAINT "user_photos_image_jpeg" CHECK ("image" LIKE 'ut:v1:%' OR ("image" ~ '^/9j/[A-Za-z0-9+/]*={0,2}$' AND char_length("image") <= 65536));--> statement-breakpoint
CREATE TRIGGER "user_photos_user_text" BEFORE INSERT OR UPDATE OF "image" ON "user_photos" FOR EACH ROW EXECUTE FUNCTION refuse_clear_user_text('image');--> statement-breakpoint
CREATE TRIGGER "user_photos_set_updated_at" BEFORE UPDATE ON "user_photos" FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
-- Private rows (ADR 0009): each user reads and writes only their own.
ALTER TABLE "user_photos" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "user_photos" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "user_photos_owner" ON "user_photos" USING ("user_id" = (SELECT app_user_id())) WITH CHECK ("user_id" = (SELECT app_user_id()));--> statement-breakpoint
CREATE TRIGGER "user_photos_not_for_admins" AFTER INSERT ON "user_photos" REFERENCING NEW TABLE AS added
  FOR EACH STATEMENT EXECUTE FUNCTION private_rows_not_for_admins();
