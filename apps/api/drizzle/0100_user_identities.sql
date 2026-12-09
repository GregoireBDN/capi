CREATE TABLE "user_identities" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"user_id" uuid NOT NULL,
	"provider" varchar(16) NOT NULL,
	"subject_key" varchar(64) NOT NULL,
	"last_used_at" timestamp with time zone,
	CONSTRAINT "user_identities_provider_subject_unique" UNIQUE("provider","subject_key"),
	CONSTRAINT "user_identities_user_provider_unique" UNIQUE("user_id","provider"),
	CONSTRAINT "user_identities_provider_known" CHECK ("user_identities"."provider" in ('google')),
	CONSTRAINT "user_identities_subject_hashed" CHECK ("user_identities"."subject_key" ~ '^[0-9a-f]{64}$')
);
--> statement-breakpoint
ALTER TABLE "user_identities" ADD CONSTRAINT "user_identities_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE TRIGGER "user_identities_set_updated_at" BEFORE UPDATE ON "user_identities" FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
-- An invited user who has not finished the invitation links nothing (#546).
CREATE TRIGGER "user_identities_user_must_be_active" BEFORE INSERT ON "user_identities"
  FOR EACH ROW EXECUTE FUNCTION user_must_be_active();--> statement-breakpoint
-- The admin account never signs in with an outside account (ADR 0012, #896).
CREATE FUNCTION user_identities_not_for_admins() RETURNS trigger
  LANGUAGE plpgsql AS $$
  BEGIN
    IF EXISTS (SELECT 1 FROM users WHERE id = NEW.user_id AND role = 'admin') THEN
      RAISE EXCEPTION 'an admin account signs in with its password or passkey only'
        USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
  END
$$;--> statement-breakpoint
CREATE TRIGGER "user_identities_not_for_admins" BEFORE INSERT OR UPDATE OF "user_id" ON "user_identities"
  FOR EACH ROW EXECUTE FUNCTION user_identities_not_for_admins();
