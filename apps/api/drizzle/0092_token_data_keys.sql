ALTER TABLE "personal_access_tokens" ADD COLUMN "data_key" text;--> statement-breakpoint
ALTER TABLE "oauth_authorization_codes" ADD COLUMN "data_key" text;--> statement-breakpoint
ALTER TABLE "oauth_tokens" ADD COLUMN "data_key" text;--> statement-breakpoint
ALTER TABLE "personal_access_tokens" ADD CONSTRAINT "personal_access_tokens_data_key_wrapped" CHECK ("personal_access_tokens"."data_key" is null or ("personal_access_tokens"."revoked_at" is null and "personal_access_tokens"."data_key" like '%.uk:v1:%'));--> statement-breakpoint
ALTER TABLE "oauth_authorization_codes" ADD CONSTRAINT "oauth_authorization_codes_data_key_wrapped" CHECK ("oauth_authorization_codes"."data_key" is null or ("oauth_authorization_codes"."used_at" is null and "oauth_authorization_codes"."data_key" like '%.uk:v1:%'));--> statement-breakpoint
ALTER TABLE "oauth_tokens" ADD CONSTRAINT "oauth_tokens_data_key_wrapped" CHECK ("oauth_tokens"."data_key" is null or ("oauth_tokens"."revoked_at" is null and "oauth_tokens"."data_key" like '%.uk:v1:%'));--> statement-breakpoint
-- #748: a token holds the user's data key only wrapped by itself, and only
-- while it lives. Revoking or rotating a token (by hand, a reuse, a grant
-- revoked, revoke-all) drops its copy in the same statement, whatever the
-- write path.
CREATE FUNCTION tokens_drop_data_key() RETURNS trigger
  LANGUAGE plpgsql AS $$
  BEGIN
    IF NEW.revoked_at IS NOT NULL THEN
      NEW.data_key := NULL;
    END IF;
    RETURN NEW;
  END
$$;--> statement-breakpoint
CREATE TRIGGER "personal_access_tokens_drop_data_key" BEFORE INSERT OR UPDATE OF "revoked_at", "data_key" ON "personal_access_tokens"
  FOR EACH ROW EXECUTE FUNCTION tokens_drop_data_key();--> statement-breakpoint
CREATE TRIGGER "oauth_tokens_drop_data_key" BEFORE INSERT OR UPDATE OF "revoked_at", "data_key" ON "oauth_tokens"
  FOR EACH ROW EXECUTE FUNCTION tokens_drop_data_key();--> statement-breakpoint
-- #748: an authorization code hands its copy to the grant's tokens once;
-- using the code (exchanged or replayed) drops it.
CREATE FUNCTION oauth_authorization_codes_drop_data_key() RETURNS trigger
  LANGUAGE plpgsql AS $$
  BEGIN
    IF NEW.used_at IS NOT NULL THEN
      NEW.data_key := NULL;
    END IF;
    RETURN NEW;
  END
$$;--> statement-breakpoint
CREATE TRIGGER "oauth_authorization_codes_drop_data_key" BEFORE INSERT OR UPDATE OF "used_at", "data_key" ON "oauth_authorization_codes"
  FOR EACH ROW EXECUTE FUNCTION oauth_authorization_codes_drop_data_key();
