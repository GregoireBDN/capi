ALTER TABLE "users" ADD COLUMN "terms_accepted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "terms_version" date;--> statement-breakpoint
-- #761, existing accounts: they signed up before the first terms (#571,
-- 2026-12-05), so they are recorded on the day before them, from the day
-- their account was opened. They are shown the terms once at their next visit.
UPDATE "users"
  SET "terms_accepted_at" = "created_at", "terms_version" = DATE '2026-12-04'
  WHERE "status" = 'active';--> statement-breakpoint
-- The date and the version of an acceptance go together.
ALTER TABLE "users" ADD CONSTRAINT "users_terms_accepted_together"
  CHECK (("terms_accepted_at" IS NULL) = ("terms_version" IS NULL));--> statement-breakpoint
-- An active user has accepted the terms; an invited one has not yet: they
-- accept them on the sign-up page.
ALTER TABLE "users" ADD CONSTRAINT "users_active_accepted_terms"
  CHECK (("status" = 'active') = ("terms_accepted_at" IS NOT NULL));--> statement-breakpoint
-- An acceptance is kept: the version never goes back, and the same version
-- keeps its first date.
CREATE FUNCTION users_terms_acceptance_kept() RETURNS trigger
  LANGUAGE plpgsql AS $$
  BEGIN
    IF OLD.terms_version IS NOT NULL AND (
         NEW.terms_version IS NULL
         OR NEW.terms_version < OLD.terms_version
         OR (NEW.terms_version = OLD.terms_version
             AND NEW.terms_accepted_at IS DISTINCT FROM OLD.terms_accepted_at)
       ) THEN
      RAISE EXCEPTION 'an accepted terms version is kept'
        USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
  END;
$$;--> statement-breakpoint
CREATE TRIGGER "users_terms_acceptance_kept" BEFORE UPDATE ON "users"
  FOR EACH ROW EXECUTE FUNCTION users_terms_acceptance_kept();
