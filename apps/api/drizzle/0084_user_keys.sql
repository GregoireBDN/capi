CREATE TYPE "public"."user_key_wrapper_kind" AS ENUM('password', 'passkey', 'recovery');--> statement-breakpoint
CREATE TABLE "user_key_wrappers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"user_id" uuid NOT NULL,
	"kind" "user_key_wrapper_kind" NOT NULL,
	"passkey_id" uuid,
	"salt" varchar(64) NOT NULL,
	"kdf" varchar(64) NOT NULL,
	"wrapped_key" text NOT NULL,
	CONSTRAINT "user_key_wrappers_passkey_named" CHECK (("user_key_wrappers"."kind" = 'passkey') = ("user_key_wrappers"."passkey_id" is not null)),
	CONSTRAINT "user_key_wrappers_wrapped" CHECK ("user_key_wrappers"."wrapped_key" like 'uk:v1:%')
);
--> statement-breakpoint
CREATE TABLE "user_keys" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"user_id" uuid NOT NULL,
	"public_key" varchar(64) NOT NULL,
	"wrapped_private_key" text NOT NULL,
	"recovery_confirmed_at" timestamp with time zone,
	CONSTRAINT "user_keys_user_id_unique" UNIQUE("user_id"),
	CONSTRAINT "user_keys_private_key_wrapped" CHECK ("user_keys"."wrapped_private_key" like 'uk:v1:%')
);
--> statement-breakpoint
ALTER TABLE "refresh_tokens" ADD COLUMN "session_key" text;--> statement-breakpoint
-- #745: a passkey's data key wrapper names a passkey of the same user.
ALTER TABLE "webauthn_credentials" ADD CONSTRAINT "webauthn_credentials_id_user_unique" UNIQUE("id","user_id");--> statement-breakpoint
ALTER TABLE "user_key_wrappers" ADD CONSTRAINT "user_key_wrappers_user_keys_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user_keys"("user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_key_wrappers" ADD CONSTRAINT "user_key_wrappers_passkey_fk" FOREIGN KEY ("passkey_id","user_id") REFERENCES "public"."webauthn_credentials"("id","user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_keys" ADD CONSTRAINT "user_keys_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "user_key_wrappers_one_per_kind" ON "user_key_wrappers" USING btree ("user_id","kind") WHERE "user_key_wrappers"."kind" <> 'passkey';--> statement-breakpoint
CREATE UNIQUE INDEX "user_key_wrappers_one_per_passkey" ON "user_key_wrappers" USING btree ("passkey_id");--> statement-breakpoint
-- #745: a session holds its data key only wrapped, and only while it lives.
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_session_key_wrapped" CHECK ("refresh_tokens"."session_key" is null or ("refresh_tokens"."revoked_at" is null and "refresh_tokens"."session_key" like '%.uk:v1:%'));--> statement-breakpoint
CREATE TRIGGER "user_keys_set_updated_at" BEFORE UPDATE ON "user_keys" FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
CREATE TRIGGER "user_key_wrappers_set_updated_at" BEFORE UPDATE ON "user_key_wrappers" FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
-- #745: revoking a session (logout, password, reuse, rotation...) drops its
-- wrapped data key in the same statement, whatever the write path.
CREATE FUNCTION refresh_tokens_drop_session_key() RETURNS trigger
  LANGUAGE plpgsql AS $$
  BEGIN
    IF NEW.revoked_at IS NOT NULL THEN
      NEW.session_key := NULL;
    END IF;
    RETURN NEW;
  END
$$;--> statement-breakpoint
CREATE TRIGGER "refresh_tokens_drop_session_key" BEFORE INSERT OR UPDATE OF "revoked_at", "session_key" ON "refresh_tokens"
  FOR EACH ROW EXECUTE FUNCTION refresh_tokens_drop_session_key();--> statement-breakpoint
-- #745, #704: the admin account holds no data, so it has no data key.
CREATE FUNCTION user_keys_not_for_admins() RETURNS trigger
  LANGUAGE plpgsql AS $$
  BEGIN
    IF EXISTS (SELECT 1 FROM users WHERE id = NEW.user_id AND role = 'admin') THEN
      RAISE EXCEPTION 'an admin account has no data key'
        USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
  END
$$;--> statement-breakpoint
CREATE TRIGGER "user_keys_not_for_admins" BEFORE INSERT OR UPDATE OF "user_id" ON "user_keys"
  FOR EACH ROW EXECUTE FUNCTION user_keys_not_for_admins();
