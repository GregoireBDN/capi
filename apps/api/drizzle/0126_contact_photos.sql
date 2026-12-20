-- #1227 a contact's photo: one small square JPEG per contact, as base64
-- under the user's key. A new private table: no existing rows.
CREATE TABLE "contact_photos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"user_id" uuid DEFAULT app_user_id() NOT NULL,
	"contact_id" uuid NOT NULL,
	"image" text NOT NULL,
	CONSTRAINT "contact_photos_one_per_contact" UNIQUE("user_id","contact_id")
);
--> statement-breakpoint
ALTER TABLE "contact_photos" ADD CONSTRAINT "contact_photos_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contact_photos" ADD CONSTRAINT "contact_photos_contact_id_contacts_id_fk" FOREIGN KEY ("contact_id") REFERENCES "public"."contacts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
-- Composite key (ADR 0009): a photo belongs to a contact of its own owner.
ALTER TABLE "contact_photos" ADD CONSTRAINT "contact_photos_contact_id_owner_fk" FOREIGN KEY ("contact_id", "user_id") REFERENCES "contacts" ("id", "user_id") ON DELETE CASCADE;--> statement-breakpoint
-- A photo is a JPEG in base64 of at most 48 KiB (65 536 characters): checked
-- here while clear, by the API once under the user's key (#746).
ALTER TABLE "contact_photos" ADD CONSTRAINT "contact_photos_image_jpeg" CHECK ("image" LIKE 'ut:v1:%' OR ("image" ~ '^/9j/[A-Za-z0-9+/]*={0,2}$' AND char_length("image") <= 65536));--> statement-breakpoint
CREATE TRIGGER "contact_photos_user_text" BEFORE INSERT OR UPDATE OF "image" ON "contact_photos" FOR EACH ROW EXECUTE FUNCTION refuse_clear_user_text('image');--> statement-breakpoint
CREATE TRIGGER "contact_photos_set_updated_at" BEFORE UPDATE ON "contact_photos" FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
-- Private rows (ADR 0009): each user reads and writes only their own.
ALTER TABLE "contact_photos" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "contact_photos" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "contact_photos_owner" ON "contact_photos" USING ("user_id" = (SELECT app_user_id())) WITH CHECK ("user_id" = (SELECT app_user_id()));--> statement-breakpoint
CREATE TRIGGER "contact_photos_not_for_admins" AFTER INSERT ON "contact_photos" REFERENCING NEW TABLE AS added
  FOR EACH STATEMENT EXECUTE FUNCTION private_rows_not_for_admins();
