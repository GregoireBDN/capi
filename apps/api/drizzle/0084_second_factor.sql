CREATE TABLE "email_sign_in_codes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"user_id" uuid NOT NULL,
	"code_hash" varchar(64) NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"used_at" timestamp with time zone,
	CONSTRAINT "email_sign_in_codes_code_hash_hex" CHECK ("email_sign_in_codes"."code_hash" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "email_sign_in_codes_expiry" CHECK ("email_sign_in_codes"."expires_at" > "email_sign_in_codes"."created_at")
);
--> statement-breakpoint
CREATE TABLE "recovery_codes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"user_id" uuid NOT NULL,
	"code_hash" varchar(64) NOT NULL,
	"used_at" timestamp with time zone,
	CONSTRAINT "recovery_codes_code_hash_hex" CHECK ("recovery_codes"."code_hash" ~ '^[0-9a-f]{64}$')
);
--> statement-breakpoint
CREATE TABLE "totp_factors" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"user_id" uuid NOT NULL,
	"secret" text NOT NULL,
	"confirmed_at" timestamp with time zone,
	"last_used_step" bigint,
	CONSTRAINT "totp_factors_used_once_confirmed" CHECK ("totp_factors"."last_used_step" is null or ("totp_factors"."confirmed_at" is not null and "totp_factors"."last_used_step" >= 0))
);
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "second_factor_failures" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "second_factor_blocked_until" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "email_sign_in_codes" ADD CONSTRAINT "email_sign_in_codes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recovery_codes" ADD CONSTRAINT "recovery_codes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "totp_factors" ADD CONSTRAINT "totp_factors_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "email_sign_in_codes_user_idx" ON "email_sign_in_codes" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "recovery_codes_user_code_unique" ON "recovery_codes" USING btree ("user_id","code_hash");--> statement-breakpoint
CREATE UNIQUE INDEX "totp_factors_one_confirmed" ON "totp_factors" USING btree ("user_id") WHERE "totp_factors"."confirmed_at" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "totp_factors_one_pending" ON "totp_factors" USING btree ("user_id") WHERE "totp_factors"."confirmed_at" is null;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_second_factor_failures_positive" CHECK ("users"."second_factor_failures" >= 0);--> statement-breakpoint
-- #566: after the password, a second step (a code by email or from an
-- authenticator app, or a recovery code). Rules the services follow, held
-- by the database too.
CREATE TRIGGER "totp_factors_set_updated_at" BEFORE UPDATE ON "totp_factors"
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
CREATE TRIGGER "recovery_codes_set_updated_at" BEFORE UPDATE ON "recovery_codes"
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
CREATE TRIGGER "email_sign_in_codes_set_updated_at" BEFORE UPDATE ON "email_sign_in_codes"
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
-- The authenticator secret is encrypted at rest (#569), never clear text.
ALTER TABLE "totp_factors" ADD CONSTRAINT "totp_factors_secret_encrypted" CHECK ("secret" LIKE 'enc:v1:%');--> statement-breakpoint
-- An invited user who has not finished their account gets none of them (#546).
CREATE TRIGGER "totp_factors_user_must_be_active" BEFORE INSERT ON "totp_factors"
  FOR EACH ROW EXECUTE FUNCTION user_must_be_active();--> statement-breakpoint
CREATE TRIGGER "recovery_codes_user_must_be_active" BEFORE INSERT ON "recovery_codes"
  FOR EACH ROW EXECUTE FUNCTION user_must_be_active();--> statement-breakpoint
CREATE TRIGGER "email_sign_in_codes_user_must_be_active" BEFORE INSERT ON "email_sign_in_codes"
  FOR EACH ROW EXECUTE FUNCTION user_must_be_active();--> statement-breakpoint
-- A confirmed app stays confirmed, its secret never changes, and the last
-- accepted step only moves forward (a code is never accepted twice).
CREATE FUNCTION totp_factors_only_forward() RETURNS trigger
  LANGUAGE plpgsql AS $$
  BEGIN
    IF OLD.confirmed_at IS NOT NULL AND NEW.confirmed_at IS DISTINCT FROM OLD.confirmed_at THEN
      RAISE EXCEPTION 'a confirmed authenticator stays confirmed'
        USING ERRCODE = 'check_violation';
    END IF;
    IF NEW.secret IS DISTINCT FROM OLD.secret OR NEW.user_id IS DISTINCT FROM OLD.user_id THEN
      RAISE EXCEPTION 'an authenticator secret never changes'
        USING ERRCODE = 'check_violation';
    END IF;
    IF OLD.last_used_step IS NOT NULL
      AND (NEW.last_used_step IS NULL OR NEW.last_used_step <= OLD.last_used_step) THEN
      RAISE EXCEPTION 'an authenticator code is accepted once'
        USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
  END
$$;--> statement-breakpoint
CREATE TRIGGER "totp_factors_only_forward" BEFORE UPDATE ON "totp_factors"
  FOR EACH ROW EXECUTE FUNCTION totp_factors_only_forward();--> statement-breakpoint
-- A recovery code or an email code is used once: once used it stays used,
-- and it never changes.
CREATE FUNCTION one_time_code_used_once() RETURNS trigger
  LANGUAGE plpgsql AS $$
  BEGIN
    IF OLD.used_at IS NOT NULL THEN
      RAISE EXCEPTION 'a one-time code is used once'
        USING ERRCODE = 'check_violation';
    END IF;
    IF NEW.code_hash IS DISTINCT FROM OLD.code_hash OR NEW.user_id IS DISTINCT FROM OLD.user_id THEN
      RAISE EXCEPTION 'a one-time code never changes'
        USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
  END
$$;--> statement-breakpoint
CREATE TRIGGER "recovery_codes_used_once" BEFORE UPDATE ON "recovery_codes"
  FOR EACH ROW EXECUTE FUNCTION one_time_code_used_once();--> statement-breakpoint
CREATE TRIGGER "email_sign_in_codes_used_once" BEFORE UPDATE ON "email_sign_in_codes"
  FOR EACH ROW EXECUTE FUNCTION one_time_code_used_once();--> statement-breakpoint
-- At most ten unused recovery codes per account.
CREATE FUNCTION recovery_codes_at_most_ten() RETURNS trigger
  LANGUAGE plpgsql AS $$
  BEGIN
    IF (SELECT count(*) FROM recovery_codes WHERE user_id = NEW.user_id AND used_at IS NULL) > 10 THEN
      RAISE EXCEPTION 'at most ten recovery codes'
        USING ERRCODE = 'check_violation';
    END IF;
    RETURN NULL;
  END
$$;--> statement-breakpoint
CREATE CONSTRAINT TRIGGER "recovery_codes_at_most_ten" AFTER INSERT ON "recovery_codes"
  FOR EACH ROW EXECUTE FUNCTION recovery_codes_at_most_ten();
