ALTER TABLE "users" ADD COLUMN "privacy_notice_seen_at" timestamp with time zone;--> statement-breakpoint
-- #670: an invited user has not read anything yet; the notice is read once
-- the invitation is accepted.
ALTER TABLE "users" ADD CONSTRAINT "users_invited_has_not_seen_notice"
  CHECK ("status" <> 'invited' OR "privacy_notice_seen_at" IS NULL);--> statement-breakpoint
-- Once read, the notice stays read: no write path clears or moves the date.
CREATE FUNCTION users_privacy_notice_stays_seen() RETURNS trigger
  LANGUAGE plpgsql AS $$
  BEGIN
    IF OLD.privacy_notice_seen_at IS NOT NULL
       AND NEW.privacy_notice_seen_at IS DISTINCT FROM OLD.privacy_notice_seen_at THEN
      RAISE EXCEPTION 'the privacy notice stays seen once seen'
        USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
  END;
$$;--> statement-breakpoint
CREATE TRIGGER "users_privacy_notice_stays_seen" BEFORE UPDATE ON "users"
  FOR EACH ROW EXECUTE FUNCTION users_privacy_notice_stays_seen();
