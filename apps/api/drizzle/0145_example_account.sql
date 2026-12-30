-- #1538 « Voir un exemple »: one account of synthetic figures that a
-- signed-in user may look at, apart from their own. It is no `user`: jobs,
-- seeds and the admin's lists leave it out.
ALTER TYPE "public"."user_role" ADD VALUE 'example';--> statement-breakpoint
-- The example account: one at most, never an instance's first account (it
-- would close the sign-up), with no password, never a tester nor suspended,
-- and an account never becomes it nor stops being it.
CREATE FUNCTION users_example_account() RETURNS trigger
  LANGUAGE plpgsql AS $$
  BEGIN
    IF TG_OP = 'UPDATE' AND OLD.role IS DISTINCT FROM NEW.role
       AND (OLD.role::text = 'example' OR NEW.role::text = 'example') THEN
      RAISE EXCEPTION 'an account never becomes the example account nor stops being it'
        USING ERRCODE = 'check_violation';
    END IF;
    IF NEW.role::text <> 'example' THEN
      RETURN NEW;
    END IF;
    IF NEW.password_hash IS NOT NULL OR NEW.disabled_at IS NOT NULL
       OR NEW.tester_since IS NOT NULL OR NEW.usage_refused_at IS NOT NULL
       OR NEW.reads_testers_since IS NOT NULL OR NEW.status::text <> 'active' THEN
      RAISE EXCEPTION 'the example account has no password and is nobody''s account'
        USING ERRCODE = 'check_violation';
    END IF;
    IF TG_OP = 'INSERT' THEN
      IF EXISTS (SELECT 1 FROM users WHERE role::text = 'example') THEN
        RAISE EXCEPTION 'there is one example account at most'
          USING ERRCODE = 'unique_violation';
      END IF;
      IF NOT EXISTS (SELECT 1 FROM users WHERE role::text = 'user') THEN
        RAISE EXCEPTION 'the example account comes after a user''s'
          USING ERRCODE = 'check_violation';
      END IF;
    END IF;
    RETURN NEW;
  END
$$;--> statement-breakpoint
CREATE TRIGGER "users_example_account" BEFORE INSERT OR UPDATE ON "users"
  FOR EACH ROW EXECUTE FUNCTION users_example_account();--> statement-breakpoint
-- Nobody signs in to the example account: no session, passkey, access
-- token, OAuth grant, second factor nor outside account, like an invited
-- or a suspended user (the triggers of 0062, 0068, 0084 and 0101).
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
    IF EXISTS (SELECT 1 FROM users WHERE id = NEW.user_id AND role::text = 'example') THEN
      RAISE EXCEPTION 'nobody signs in to the example account'
        USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
  END
$$;
