-- #1911 (the owner, 2027-01-01): the common budget (#562) goes, the usual
-- share (#1879) answers the same need. Its limits and what each side wrote in
-- it are deleted; nobody's own transactions, budgets or money owed change.
--
-- Existing rows, each user's as that user (row-level security holds for the
-- migrate role too, unless it is a superuser): the notices and keys of a
-- common budget, its module's switch, the settings of its notification.
DO $$
  DECLARE
    previous text := current_setting('app.user_id', true);
    uid uuid;
  BEGIN
    FOR uid IN SELECT "id" FROM "users" LOOP
      PERFORM set_config('app.user_id', uid::text, true);
      DELETE FROM "friend_notices" WHERE "budget_id" IS NOT NULL;
      DELETE FROM "shared_object_keys" WHERE "budget_id" IS NOT NULL;
      DELETE FROM "user_modules" WHERE "module" = 'shared-budget';
      DELETE FROM "notification_settings" WHERE "kind" = 'shared_budget_changed';
      DELETE FROM "notification_alerts" WHERE "kind" = 'shared_budget_changed';
      DELETE FROM "notification_queue" WHERE "kind" = 'shared_budget_changed';
      -- The deferred checks of these rows, as their user.
      SET CONSTRAINTS ALL IMMEDIATE;
      SET CONSTRAINTS ALL DEFERRED;
    END LOOP;
    PERFORM set_config('app.user_id', coalesce(previous, ''), true);
  END
$$;--> statement-breakpoint
-- The tables, then the functions only their triggers and policies called.
DROP TABLE "shared_budget_categories" CASCADE;--> statement-breakpoint
DROP TABLE "shared_budget_spending" CASCADE;--> statement-breakpoint
DROP TABLE "shared_budget_months" CASCADE;--> statement-breakpoint
DROP TABLE "shared_budget_targets" CASCADE;--> statement-breakpoint
DROP TABLE "shared_budget_lines" CASCADE;--> statement-breakpoint
DROP TABLE "shared_budgets" CASCADE;--> statement-breakpoint
DROP FUNCTION shared_budgets_sides();--> statement-breakpoint
DROP FUNCTION shared_budgets_nobody_left();--> statement-breakpoint
DROP FUNCTION shared_budgets_left();--> statement-breakpoint
DROP FUNCTION shared_budgets_kept();--> statement-breakpoint
DROP FUNCTION shared_budgets_notify();--> statement-breakpoint
DROP FUNCTION shared_budget_rows_stay();--> statement-breakpoint
DROP FUNCTION shared_budget_spending_own();--> statement-breakpoint
DROP FUNCTION shared_budget_categories_member();--> statement-breakpoint
DROP FUNCTION shared_object_keys_left();--> statement-breakpoint
-- A shared key is a contact link's: read and written by the link's members
-- (each seals the key to the other); a member still sees their own copy.
DROP POLICY "shared_object_keys_members" ON "shared_object_keys";--> statement-breakpoint
DROP FUNCTION app_shared_object_member(uuid, uuid);--> statement-breakpoint
DROP FUNCTION app_shared_budget_member(uuid);--> statement-breakpoint
ALTER TABLE "shared_object_keys" DROP CONSTRAINT "shared_object_keys_one_object";--> statement-breakpoint
DROP INDEX "shared_object_keys_budget_member_unique";--> statement-breakpoint
DROP INDEX "shared_object_keys_link_member_unique";--> statement-breakpoint
ALTER TABLE "shared_object_keys" DROP COLUMN "budget_id";--> statement-breakpoint
ALTER TABLE "shared_object_keys" ALTER COLUMN "link_id" SET NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "shared_object_keys_link_member_unique" ON "shared_object_keys" USING btree ("link_id","member_user_id");--> statement-breakpoint
CREATE FUNCTION app_shared_object_member(link uuid) RETURNS boolean
  LANGUAGE sql STABLE AS $$
  SELECT EXISTS (
    SELECT 1 FROM contact_links l
     WHERE l.id = link AND l.accepted_at IS NOT NULL
       AND (l.from_user_id = app_user_id() OR l.to_user_id = app_user_id()))
$$;--> statement-breakpoint
CREATE POLICY "shared_object_keys_members" ON "shared_object_keys"
  USING ("member_user_id" = (SELECT app_user_id()) OR app_shared_object_member("link_id"))
  WITH CHECK (app_shared_object_member("link_id"));--> statement-breakpoint
-- A copy is sealed to a member of its link, for their current public key,
-- and stays theirs and its link's.
CREATE OR REPLACE FUNCTION shared_object_keys_member() RETURNS trigger
  LANGUAGE plpgsql AS $$
  BEGIN
    IF TG_OP = 'UPDATE' AND (NEW.link_id IS DISTINCT FROM OLD.link_id
        OR NEW.member_user_id IS DISTINCT FROM OLD.member_user_id) THEN
      RAISE EXCEPTION 'a copy of a shared key stays its member''s'
        USING ERRCODE = 'check_violation';
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM contact_links l
       WHERE l.id = NEW.link_id AND l.accepted_at IS NOT NULL
         AND NEW.member_user_id IN (l.from_user_id, l.to_user_id)) THEN
      RAISE EXCEPTION 'a shared key is sealed to a member of its object'
        USING ERRCODE = 'check_violation';
    END IF;
    IF (TG_OP = 'INSERT' OR NEW.public_key IS DISTINCT FROM OLD.public_key
        OR NEW.wrapped_key IS DISTINCT FROM OLD.wrapped_key)
       AND NEW.public_key IS DISTINCT FROM (
         SELECT k.public_key FROM user_keys k WHERE k.user_id = NEW.member_user_id) THEN
      RAISE EXCEPTION 'a shared key is sealed to the member''s current public key'
        USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
  END
$$;--> statement-breakpoint
-- Once a link has a key, its text columns take only values under that key
-- (#750), whoever writes; before, never one.
CREATE OR REPLACE FUNCTION refuse_clear_shared_text() RETURNS trigger
  LANGUAGE plpgsql AS $$
  DECLARE
    object_column text := TG_ARGV[0];
    object_id uuid := (to_jsonb(NEW) ->> object_column)::uuid;
    keyed boolean;
    value text;
  BEGIN
    keyed := EXISTS (
      SELECT 1 FROM shared_object_keys k
       WHERE k.link_id = object_id);
    FOR i IN 1 .. TG_NARGS - 1 LOOP
      value := to_jsonb(NEW) ->> TG_ARGV[i];
      CONTINUE WHEN value IS NULL;
      CONTINUE WHEN TG_OP = 'UPDATE' AND value IS NOT DISTINCT FROM (to_jsonb(OLD) ->> TG_ARGV[i]);
      IF left(value, 6) = 'sk:v1:' THEN
        IF NOT keyed OR left(value, 43) <> 'sk:v1:' || object_id::text || ':' THEN
          RAISE EXCEPTION 'a shared text is under its own object''s key'
            USING ERRCODE = 'check_violation';
        END IF;
      ELSIF keyed THEN
        RAISE EXCEPTION 'a shared object with a key takes no clear text'
          USING ERRCODE = 'check_violation';
      END IF;
    END LOOP;
    RETURN NEW;
  END
$$;--> statement-breakpoint
-- A friend's notice is about a link or a claim on it.
ALTER TABLE "friend_notices" DROP CONSTRAINT "friend_notices_subject";--> statement-breakpoint
DROP INDEX "friend_notices_budget_id_index";--> statement-breakpoint
ALTER TABLE "friend_notices" DROP COLUMN "budget_id";--> statement-breakpoint
ALTER TABLE "friend_notices" ALTER COLUMN "kind" SET DATA TYPE text;--> statement-breakpoint
DROP TYPE "public"."friend_notice_kind";--> statement-breakpoint
CREATE TYPE "public"."friend_notice_kind" AS ENUM('link_requested', 'link_accepted', 'invitation_accepted', 'shared_expense_added', 'shared_expense_disputed', 'friend_repaid');--> statement-breakpoint
ALTER TABLE "friend_notices" ALTER COLUMN "kind" SET DATA TYPE "public"."friend_notice_kind" USING "kind"::"public"."friend_notice_kind";--> statement-breakpoint
ALTER TABLE "friend_notices" ADD CONSTRAINT "friend_notices_subject" CHECK (case
        when "friend_notices"."kind" in ('link_requested', 'link_accepted', 'invitation_accepted')
          then "friend_notices"."link_id" is not null and "friend_notices"."claim_id" is null
        else "friend_notices"."link_id" is not null and "friend_notices"."claim_id" is not null
      end);--> statement-breakpoint
CREATE OR REPLACE FUNCTION friend_notices_sides() RETURNS trigger
  LANGUAGE plpgsql AS $$
  DECLARE me uuid := app_user_id();
  BEGIN
    IF TG_OP = 'INSERT' THEN
      IF NEW.from_user_id IS DISTINCT FROM me OR NEW.notified_at IS NOT NULL THEN
        RAISE EXCEPTION 'a friend notice is written by the one who acted'
          USING ERRCODE = 'check_violation';
      END IF;
      IF NEW.link_id IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM contact_links l
         WHERE l.id = NEW.link_id
           AND ((l.from_user_id = NEW.from_user_id AND (l.to_user_id = NEW.to_user_id
                  OR (l.to_user_id IS NULL AND l.to_email = (SELECT lower(u.email) FROM users u WHERE u.id = NEW.to_user_id))))
             OR (l.from_user_id = NEW.to_user_id AND (l.to_user_id = NEW.from_user_id
                  OR (l.to_user_id IS NULL AND l.to_email = (SELECT lower(u.email) FROM users u WHERE u.id = NEW.from_user_id)))))) THEN
        RAISE EXCEPTION 'a friend notice joins the two people of a link'
          USING ERRCODE = 'check_violation';
      END IF;
      IF NEW.claim_id IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM shared_claims c
         WHERE c.id = NEW.claim_id AND c.link_id = NEW.link_id
           AND ((c.from_user_id = NEW.from_user_id AND c.to_user_id = NEW.to_user_id)
             OR (c.from_user_id = NEW.to_user_id AND c.to_user_id = NEW.from_user_id))) THEN
        RAISE EXCEPTION 'a friend notice names a claim of the two'
          USING ERRCODE = 'check_violation';
      END IF;
      IF EXISTS (
        SELECT 1 FROM friend_notices n
         WHERE n.to_user_id = NEW.to_user_id AND n.from_user_id = NEW.from_user_id
           AND n.kind = NEW.kind AND n.notified_at IS NULL
           AND n.link_id IS NOT DISTINCT FROM NEW.link_id
           AND n.claim_id IS NOT DISTINCT FROM NEW.claim_id) THEN
        RETURN NULL;
      END IF;
      NEW.created_at := now();
      RETURN NEW;
    END IF;
    IF NEW.kind IS DISTINCT FROM OLD.kind
       OR NEW.from_user_id IS DISTINCT FROM OLD.from_user_id
       OR NEW.to_user_id IS DISTINCT FROM OLD.to_user_id
       OR NEW.link_id IS DISTINCT FROM OLD.link_id
       OR NEW.claim_id IS DISTINCT FROM OLD.claim_id
       OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
      RAISE EXCEPTION 'a friend notice never changes'
        USING ERRCODE = 'check_violation';
    END IF;
    IF NEW.notified_at IS DISTINCT FROM OLD.notified_at
       AND (me IS DISTINCT FROM NEW.to_user_id OR OLD.notified_at IS NOT NULL
            OR NEW.notified_at IS NULL) THEN
      RAISE EXCEPTION 'only the one told marks a friend notice told, once'
        USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
  END
$$;--> statement-breakpoint
-- Same list as `MODULES` in @capi/shared/modules (checked by
-- modules.service.spec.ts).
CREATE OR REPLACE FUNCTION module_registry() RETURNS TABLE (module text, depends_on text[], default_on boolean)
  LANGUAGE sql IMMUTABLE AS $$
  VALUES
    ('assistant', '{}'::text[], false),
    ('subscriptions', '{}'::text[], true),
    ('shared-expenses', '{}'::text[], false),
    ('fuel', '{shared-expenses}'::text[], false),
    ('envelopes', '{}'::text[], false),
    ('investments', '{}'::text[], false),
    ('pea', '{investments}'::text[], false),
    ('life-insurance', '{investments}'::text[], false),
    ('securities', '{investments}'::text[], false),
    ('crypto', '{investments}'::text[], false),
    ('documents', '{}'::text[], false),
    ('salary', '{}'::text[], false),
    ('forecast', '{}'::text[], true),
    ('month-close', '{}'::text[], false),
    ('year-review', '{}'::text[], true)
$$;
