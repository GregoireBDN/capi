CREATE TYPE "public"."user_role" AS ENUM('admin', 'user');--> statement-breakpoint
CREATE TYPE "public"."user_status" AS ENUM('invited', 'active');--> statement-breakpoint
CREATE TABLE "invitations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"user_id" uuid NOT NULL,
	"invited_by" uuid,
	"code_hash" varchar(64) NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"used_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	CONSTRAINT "invitations_code_hash_unique" UNIQUE("code_hash")
);
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "role" "user_role" DEFAULT 'user' NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "status" "user_status" DEFAULT 'active' NOT NULL;--> statement-breakpoint
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_invited_by_users_id_fk" FOREIGN KEY ("invited_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "invitations_user_id_idx" ON "invitations" USING btree ("user_id");--> statement-breakpoint
CREATE TRIGGER "invitations_set_updated_at" BEFORE UPDATE ON "invitations" FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
-- #546: the first account is the admin (ADR 0009); on an existing instance
-- that is the oldest user (the owner; on staging and previews, the demo's).
UPDATE "users" SET "role" = 'admin'
  WHERE "id" = (SELECT "id" FROM "users" ORDER BY "created_at", "id" LIMIT 1);--> statement-breakpoint
-- An invited user has no password yet: it is set when the invitation is used.
ALTER TABLE "users" ADD CONSTRAINT "users_invited_without_password"
  CHECK ("status" <> 'invited' OR "password_hash" IS NULL);--> statement-breakpoint
-- An invitation is used or revoked, never both, and only once.
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_used_or_revoked"
  CHECK ("used_at" IS NULL OR "revoked_at" IS NULL);--> statement-breakpoint
-- At most one live invitation per user: resending revokes the old one first.
CREATE UNIQUE INDEX "invitations_one_live_per_user" ON "invitations" ("user_id")
  WHERE "used_at" IS NULL AND "revoked_at" IS NULL;--> statement-breakpoint
-- A used or revoked invitation stays so: no write path can bring it back.
CREATE FUNCTION invitations_stay_spent() RETURNS trigger
  LANGUAGE plpgsql AS $$
  BEGIN
    IF (OLD.used_at IS NOT NULL OR OLD.revoked_at IS NOT NULL)
       AND (NEW.used_at IS DISTINCT FROM OLD.used_at
            OR NEW.revoked_at IS DISTINCT FROM OLD.revoked_at
            OR NEW.code_hash IS DISTINCT FROM OLD.code_hash
            OR NEW.expires_at IS DISTINCT FROM OLD.expires_at) THEN
      RAISE EXCEPTION 'invitation already used or revoked'
        USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
  END
$$;--> statement-breakpoint
CREATE TRIGGER "invitations_stay_spent" BEFORE UPDATE ON "invitations"
  FOR EACH ROW EXECUTE FUNCTION invitations_stay_spent();--> statement-breakpoint
-- An invited user can't sign in until the invitation is used: no session,
-- no passkey, no access token, whatever the write path.
CREATE FUNCTION user_must_be_active() RETURNS trigger
  LANGUAGE plpgsql AS $$
  BEGIN
    IF EXISTS (SELECT 1 FROM users WHERE id = NEW.user_id AND status = 'invited') THEN
      RAISE EXCEPTION 'user has not accepted the invitation yet'
        USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
  END
$$;--> statement-breakpoint
CREATE TRIGGER "refresh_tokens_user_must_be_active" BEFORE INSERT ON "refresh_tokens"
  FOR EACH ROW EXECUTE FUNCTION user_must_be_active();--> statement-breakpoint
CREATE TRIGGER "webauthn_credentials_user_must_be_active" BEFORE INSERT ON "webauthn_credentials"
  FOR EACH ROW EXECUTE FUNCTION user_must_be_active();--> statement-breakpoint
CREATE TRIGGER "personal_access_tokens_user_must_be_active" BEFORE INSERT ON "personal_access_tokens"
  FOR EACH ROW EXECUTE FUNCTION user_must_be_active();--> statement-breakpoint
-- An active user never goes back to invited (cancelling deletes the user).
CREATE FUNCTION users_stay_active() RETURNS trigger
  LANGUAGE plpgsql AS $$
  BEGIN
    IF OLD.status = 'active' AND NEW.status = 'invited' THEN
      RAISE EXCEPTION 'an active user cannot become invited again'
        USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
  END
$$;--> statement-breakpoint
CREATE TRIGGER "users_stay_active" BEFORE UPDATE OF "status" ON "users"
  FOR EACH ROW EXECUTE FUNCTION users_stay_active();
