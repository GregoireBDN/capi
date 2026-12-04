CREATE TABLE "instance_claim" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TRIGGER "instance_claim_set_updated_at" BEFORE UPDATE ON "instance_claim" FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
-- #547: an instance that has (or had) an account is claimed for good.
INSERT INTO "instance_claim" ("created_at")
  SELECT now() WHERE EXISTS (SELECT 1 FROM "users");--> statement-breakpoint
-- Every first user claims the instance, whatever the write path (sign-up,
-- the demo seed, a script).
CREATE FUNCTION users_claim_instance() RETURNS trigger
  LANGUAGE plpgsql AS $$
  BEGIN
    IF NOT EXISTS (SELECT 1 FROM instance_claim) THEN
      INSERT INTO instance_claim DEFAULT VALUES;
    END IF;
    RETURN NULL;
  END
$$;--> statement-breakpoint
CREATE TRIGGER "users_claim_instance" AFTER INSERT ON "users"
  FOR EACH STATEMENT EXECUTE FUNCTION users_claim_instance();--> statement-breakpoint
-- Sign-up never reopens by deletion: once claimed, an empty instance takes no
-- first user again (only the server's operator deletes the claim).
CREATE FUNCTION users_sign_up_stays_closed() RETURNS trigger
  LANGUAGE plpgsql AS $$
  BEGIN
    IF NOT EXISTS (SELECT 1 FROM users) AND EXISTS (SELECT 1 FROM instance_claim) THEN
      RAISE EXCEPTION 'sign-up is closed: this instance already had an account'
        USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
  END
$$;--> statement-breakpoint
CREATE TRIGGER "users_sign_up_stays_closed" BEFORE INSERT ON "users"
  FOR EACH ROW EXECUTE FUNCTION users_sign_up_stays_closed();--> statement-breakpoint
-- The last admin can't go while other users exist (by deletion or by losing
-- the role): someone must still be able to invite and manage them.
CREATE FUNCTION users_keep_an_admin() RETURNS trigger
  LANGUAGE plpgsql AS $$
  BEGIN
    IF EXISTS (SELECT 1 FROM gone WHERE role = 'admin')
       AND EXISTS (SELECT 1 FROM users)
       AND NOT EXISTS (SELECT 1 FROM users WHERE role = 'admin') THEN
      RAISE EXCEPTION 'the last admin cannot leave while other users exist'
        USING ERRCODE = 'check_violation';
    END IF;
    RETURN NULL;
  END
$$;--> statement-breakpoint
CREATE TRIGGER "users_keep_an_admin_on_delete" AFTER DELETE ON "users"
  REFERENCING OLD TABLE AS gone
  FOR EACH STATEMENT EXECUTE FUNCTION users_keep_an_admin();--> statement-breakpoint
CREATE TRIGGER "users_keep_an_admin_on_update" AFTER UPDATE ON "users"
  REFERENCING OLD TABLE AS gone
  FOR EACH STATEMENT EXECUTE FUNCTION users_keep_an_admin();
