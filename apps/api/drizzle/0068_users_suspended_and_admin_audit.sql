CREATE TYPE "public"."admin_action" AS ENUM('invite', 'resend_invitation', 'cancel_invitation', 'suspend', 'reactivate', 'delete_user', 'test_email');--> statement-breakpoint
CREATE TABLE "admin_audit" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"admin_id" uuid,
	"action" "admin_action" NOT NULL,
	"target_user_id" uuid
);
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "disabled_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "last_sign_in_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "admin_audit" ADD CONSTRAINT "admin_audit_admin_id_users_id_fk" FOREIGN KEY ("admin_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "admin_audit_created_at_idx" ON "admin_audit" USING btree ("created_at");--> statement-breakpoint
CREATE TRIGGER "admin_audit_set_updated_at" BEFORE UPDATE ON "admin_audit" FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
-- #560: a journal line is never rewritten; only its admin goes null when that
-- account is deleted (ON DELETE SET NULL).
CREATE FUNCTION admin_audit_stays() RETURNS trigger
  LANGUAGE plpgsql AS $$
  BEGIN
    IF NEW.action IS DISTINCT FROM OLD.action
       OR NEW.target_user_id IS DISTINCT FROM OLD.target_user_id
       OR NEW.created_at IS DISTINCT FROM OLD.created_at
       OR (NEW.admin_id IS DISTINCT FROM OLD.admin_id AND NEW.admin_id IS NOT NULL) THEN
      RAISE EXCEPTION 'an admin journal line is never changed'
        USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
  END
$$;--> statement-breakpoint
CREATE TRIGGER "admin_audit_stays" BEFORE UPDATE ON "admin_audit"
  FOR EACH ROW EXECUTE FUNCTION admin_audit_stays();--> statement-breakpoint
-- #560: only an active account is suspended (an invited one is cancelled).
ALTER TABLE "users" ADD CONSTRAINT "users_only_active_suspended"
  CHECK ("disabled_at" IS NULL OR "status" = 'active');--> statement-breakpoint
-- #560: an admin is never suspended: someone must still be able to manage.
ALTER TABLE "users" ADD CONSTRAINT "users_admin_never_suspended"
  CHECK ("disabled_at" IS NULL OR "role" <> 'admin');--> statement-breakpoint
-- The last sign-in, until now only in the sessions: from their newest one.
UPDATE "users" u SET "last_sign_in_at" = s.at
  FROM (SELECT "user_id", max("authenticated_at") AS at FROM "refresh_tokens"
        GROUP BY "user_id") s
  WHERE s."user_id" = u."id" AND s.at IS NOT NULL;--> statement-breakpoint
-- #546 + #560: neither an invited nor a suspended user gets a session, a
-- passkey, an access token or an OAuth grant, whatever the write path.
CREATE OR REPLACE FUNCTION user_must_be_active() RETURNS trigger
  LANGUAGE plpgsql AS $$
  BEGIN
    IF EXISTS (SELECT 1 FROM users WHERE id = NEW.user_id AND status = 'invited') THEN
      RAISE EXCEPTION 'user has not accepted the invitation yet'
        USING ERRCODE = 'check_violation';
    END IF;
    IF EXISTS (SELECT 1 FROM users WHERE id = NEW.user_id AND disabled_at IS NOT NULL) THEN
      RAISE EXCEPTION 'user is suspended'
        USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
  END
$$;--> statement-breakpoint
CREATE TRIGGER "oauth_grants_user_must_be_active" BEFORE INSERT ON "oauth_grants"
  FOR EACH ROW EXECUTE FUNCTION user_must_be_active();--> statement-breakpoint
-- #560: suspending ends everything at once, in the same statement: sessions,
-- access tokens, OAuth grants and their tokens. Reactivating gives none back.
CREATE FUNCTION users_suspended_lose_access() RETURNS trigger
  LANGUAGE plpgsql AS $$
  BEGIN
    UPDATE refresh_tokens SET revoked_at = now(), revoked_reason = 'suspended'
      WHERE user_id = NEW.id AND revoked_at IS NULL;
    UPDATE personal_access_tokens SET revoked_at = now()
      WHERE user_id = NEW.id AND revoked_at IS NULL;
    UPDATE oauth_tokens SET revoked_at = now()
      WHERE revoked_at IS NULL
        AND grant_id IN (SELECT id FROM oauth_grants WHERE user_id = NEW.id);
    UPDATE oauth_grants SET revoked_at = now()
      WHERE user_id = NEW.id AND revoked_at IS NULL;
    RETURN NULL;
  END
$$;--> statement-breakpoint
CREATE TRIGGER "users_suspended_lose_access" AFTER UPDATE OF "disabled_at" ON "users"
  FOR EACH ROW WHEN (NEW.disabled_at IS NOT NULL AND OLD.disabled_at IS NULL)
  EXECUTE FUNCTION users_suspended_lose_access();
